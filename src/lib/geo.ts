import type { Day, LngLat, MapArea, Stop, TransportMode, Trip } from "../types/trip";

/**
 * Turns the itinerary into what the map draws: one point per distinct place and one leg
 * per move between two positioned stops. Positions come from the data only (place.coords,
 * stay.coords, airports, stop.at); nothing is geocoded at run time.
 */

export type PointKind = "stay" | "airport" | "sight" | "stop";

/** One stop at a point. `seq` is the stop's place in the whole itinerary, for sorting. */
export type Visit = { day: number; time?: string; title: string; seq: number };

export type MapPoint = {
  id: string;
  coords: LngLat;
  kind: PointKind;
  name: string;
  /** Shorter name for the zoomed-out map: the city of an airport ("リマ"), else the name. */
  short: string;
  visits: Visit[];
};

export type LegMode = TransportMode | "unknown";

export type MapLeg = {
  /** Days the leg belongs to: the day it leaves and, for overnight moves, the day it arrives. */
  days: number[];
  mode: LegMode;
  /** Ids of the points at either end. */
  from: string;
  to: string;
  path: LngLat[];
};

export type TripGeometry = { points: MapPoint[]; legs: MapLeg[] };

/** Which kind wins when two things share a position (a stay is more useful than "チェックアウト"). */
const KIND_RANK: Record<PointKind, number> = { stay: 0, airport: 1, sight: 2, stop: 3 };

/** The leg takes the style of its most significant mode, e.g. taxi + walk draws as taxi. */
const MODE_RANK: TransportMode[] = [
  "flight",
  "train",
  "bus",
  "boat",
  "cablecar",
  "car",
  "taxi",
  "walk",
];

function position(
  trip: Trip,
  stop: Stop,
): { coords: LngLat; kind: PointKind; name: string; short: string } | undefined {
  if (stop.place?.coords) {
    const { coords, name } = stop.place;
    return { coords, kind: "sight", name, short: name };
  }
  if (stop.at) return { coords: stop.at, kind: "stop", name: stop.title, short: stop.title };
  if (stop.stay) {
    const stay = trip.stays.find((s) => s.id === stop.stay);
    if (stay?.coords) {
      return { coords: stay.coords, kind: "stay", name: stay.name, short: stay.name };
    }
  }
  if (stop.flight) {
    const flight = trip.flights.find((f) => f.id === stop.flight);
    if (!flight) return undefined;
    // A flight stop is its arrival when the time matches, otherwise its departure.
    const end = stop.time === flight.to.time ? flight.to : flight.from;
    const coords = trip.airports?.[end.code];
    if (coords) {
      // The map names an airport by its city: "ラパス（エル・アルト）" → "ラパス".
      const city = end.airport.replace(/（.*）$/, "");
      return { coords, kind: "airport", name: `${end.code} ${end.airport}`, short: city };
    }
  }
  return undefined;
}

const key = ([lng, lat]: LngLat) => `${lng.toFixed(4)},${lat.toFixed(4)}`;

export function tripGeometry(trip: Trip): TripGeometry {
  const points = new Map<string, MapPoint>();
  const legs: MapLeg[] = [];
  let last: { id: string; coords: LngLat; day: number } | undefined;
  let modes: TransportMode[] = [];
  let seq = 0;

  trip.days.forEach((day, i) => {
    const dayNumber = i + 1;
    for (const entry of day.entries) {
      if (entry.kind === "move") {
        modes.push(entry.mode);
        continue;
      }
      const pos = position(trip, entry);
      if (!pos) continue;

      const k = key(pos.coords);
      let point = points.get(k);
      const visit = { day: dayNumber, time: entry.time, title: entry.title, seq: seq++ };
      if (!point) {
        point = { id: `p${points.size}`, ...pos, visits: [visit] };
        points.set(k, point);
      } else {
        point.visits.push(visit);
        if (KIND_RANK[pos.kind] < KIND_RANK[point.kind]) Object.assign(point, pos);
      }

      if (last && last.id !== point.id) {
        const mode = MODE_RANK.find((m) => modes.includes(m)) ?? "unknown";
        legs.push({
          days: [...new Set([last.day, dayNumber])],
          mode,
          from: last.id,
          to: point.id,
          path:
            mode === "flight" ? greatCircle(last.coords, pos.coords) : [last.coords, pos.coords],
        });
      }
      last = { id: point.id, coords: point.coords, day: dayNumber };
      modes = [];
    }
  });

  return { points: [...points.values()], legs };
}

/** Points along the great circle, with longitudes unwrapped so the line never jumps ±360°. */
function greatCircle(a: LngLat, b: LngLat, steps = 64): LngLat[] {
  const rad = Math.PI / 180;
  const [l1, p1, l2, p2] = [a[0] * rad, a[1] * rad, b[0] * rad, b[1] * rad];
  const d =
    2 *
    Math.asin(
      Math.sqrt(
        Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2,
      ),
    );
  if (d < 1e-6) return [a, b];
  const path: LngLat[] = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const A = Math.sin((1 - f) * d) / Math.sin(d);
    const B = Math.sin(f * d) / Math.sin(d);
    const x = A * Math.cos(p1) * Math.cos(l1) + B * Math.cos(p2) * Math.cos(l2);
    const y = A * Math.cos(p1) * Math.sin(l1) + B * Math.cos(p2) * Math.sin(l2);
    const z = A * Math.sin(p1) + B * Math.sin(p2);
    let lng = Math.atan2(y, x) / rad;
    const prev = path.at(-1);
    if (prev) while (lng - prev[0] > 180) lng -= 360;
    if (prev) while (lng - prev[0] < -180) lng += 360;
    path.push([lng, Math.atan2(z, Math.hypot(x, y)) / rad]);
  }
  return path;
}

/**
 * Bounds around the given positions. When the spread is shorter across the antimeridian
 * (Tokyo and South America), longitudes are shifted east so the box takes that side.
 */
export function boundsOf(coords: LngLat[]): [LngLat, LngLat] | undefined {
  if (coords.length === 0) return undefined;
  const box = (list: LngLat[]) => {
    const lngs = list.map((c) => c[0]);
    const lats = list.map((c) => c[1]);
    return [
      [Math.min(...lngs), Math.min(...lats)],
      [Math.max(...lngs), Math.max(...lats)],
    ] as [LngLat, LngLat];
  };
  // Flight arcs are unwrapped past ±180°; bring every longitude back into [-180, 180) first.
  const wrapped = coords.map(([lng, lat]): LngLat => [
    ((((lng + 180) % 360) + 360) % 360) - 180,
    lat,
  ]);
  const plain = box(wrapped);
  const shifted = box(wrapped.map(([lng, lat]) => [lng < 0 ? lng + 360 : lng, lat]));
  const span = (b: [LngLat, LngLat]) => b[1][0] - b[0][0];
  return span(shifted) < span(plain) ? shifted : plain;
}

function contains([[w, s], [e, n]]: [LngLat, LngLat], [lng, lat]: LngLat) {
  return lng >= w && lng <= e && lat >= s && lat <= n;
}

const size = ([[w, s], [e, n]]: [LngLat, LngLat]) => (e - w) * (n - s);

/** Points visited on the given day. */
export function pointsOfDay(geometry: TripGeometry, day: number) {
  return geometry.points.filter((p) => p.visits.some((v) => v.day === day));
}

/** Points inside an area. */
export function pointsIn(geometry: TripGeometry, area: MapArea) {
  return geometry.points.filter((p) => contains(area.bounds, p.coords));
}

/**
 * The map area that best frames a day: the one named in the data, else the smallest area
 * holding every point of the day. Undefined means the whole route.
 */
export function areaOfDay(trip: Trip, geometry: TripGeometry, day: Day, dayNumber: number) {
  const areas = trip.mapAreas ?? [];
  if (day.mapArea) return areas.find((a) => a.id === day.mapArea);
  const coords = pointsOfDay(geometry, dayNumber).map((p) => p.coords);
  if (coords.length === 0) return undefined;
  return areas
    .filter((a) => coords.every((c) => contains(a.bounds, c)))
    .sort((a, b) => size(a.bounds) - size(b.bounds))[0];
}

/* ---------- 重なりをほどく ----------
 * 縮尺ごとに、画面上で近い点を 1 つの点にまとめ、線はまとめた点どうしを結び直す。
 * 同じ 2 点を結ぶ線（往復の便、行きと帰りの車）は 1 本にする。
 */

/** Which point names a group: an airport gives its city, then a sight, a stay, a stop. */
const LEAD_RANK: Record<PointKind, number> = { airport: 0, sight: 1, stay: 2, stop: 3 };

export type MapGroup = {
  /** The leading point's id. */
  id: string;
  coords: LngLat;
  kind: PointKind;
  label: string;
  members: MapPoint[];
};

export type GroupedLeg = { days: number[]; mode: LegMode; path: LngLat[] };

/** Web Mercator pixel position at the zoom (MapLibre's 512px tiles). */
function pixel([lng, lat]: LngLat, zoom: number) {
  const size = 512 * 2 ** zoom;
  const s = Math.sin((Math.max(-85, Math.min(85, lat)) * Math.PI) / 180);
  return [
    ((lng + 180) / 360) * size,
    (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size,
  ] as const;
}

/**
 * Groups points that would sit within `radius` pixels of a stronger point at this zoom.
 * The strongest point (airport, then sight…) stays where it is. The group is named by
 * - the smallest map area that holds every member and has shrunk to about a dot on screen,
 *   when the group holds several airports or none ("ペルーとボリビア", "マチュピチュ");
 * - else its airport's city ("クスコ"), else its first point's name.
 */
export function groupPoints(
  points: MapPoint[],
  zoom: number,
  areas: MapArea[] = [],
  radius = 36,
): MapGroup[] {
  const order = [...points].sort(
    (a, b) => LEAD_RANK[a.kind] - LEAD_RANK[b.kind] || a.visits[0].seq - b.visits[0].seq,
  );
  const groups: (MapGroup & { at: readonly [number, number] })[] = [];
  for (const point of order) {
    const at = pixel(point.coords, zoom);
    const near = groups.find((g) => Math.hypot(g.at[0] - at[0], g.at[1] - at[1]) < radius);
    if (near) {
      near.members.push(point);
      continue;
    }
    groups.push({
      id: point.id,
      coords: point.coords,
      kind: point.kind,
      label: point.kind === "airport" ? point.short : point.name,
      members: [point],
      at,
    });
  }
  const worldWidth = 512 * 2 ** zoom;
  const collapsed = areas.filter(
    (a) => ((a.bounds[1][0] - a.bounds[0][0]) / 360) * worldWidth <= radius * 3,
  );
  const named = groups.map(({ at: _at, ...group }) => {
    const airports = group.members.filter((m) => m.kind === "airport");
    if (group.members.length === 1 || airports.length === 1) return { group, area: undefined };
    const area = collapsed
      .filter((a) => group.members.every((m) => contains(a.bounds, m.coords)))
      .sort((a, b) => size(a.bounds) - size(b.bounds))[0];
    return { group, area, airports };
  });
  // An area name used by two groups would say nothing: name those by their airports' cities.
  const used = new Map<string, number>();
  for (const { area } of named) if (area) used.set(area.id, (used.get(area.id) ?? 0) + 1);
  return named.map(({ group, area, airports }) => {
    if (area && used.get(area.id) === 1) return { ...group, label: area.name };
    if (airports && airports.length > 1) {
      const cities = [...new Set(airports.map((a) => a.short))];
      const label = cities.length > 2 ? `${cities.slice(0, 2).join("、")}ほか` : cities.join("、");
      return { ...group, label };
    }
    return group;
  });
}

const modeRank = (mode: LegMode) => {
  const i = MODE_RANK.indexOf(mode as TransportMode);
  return i < 0 ? MODE_RANK.length : i;
};

const MODE_CLASS = (mode: LegMode) =>
  mode === "flight" ? "air" : mode === "walk" || mode === "unknown" ? "foot" : "ground";

/** Legs between groups: legs inside one group vanish, legs joining the same two groups merge. */
export function groupLegs(legs: MapLeg[], groups: MapGroup[]): GroupedLeg[] {
  const groupOf = new Map<string, MapGroup>();
  for (const group of groups) for (const member of group.members) groupOf.set(member.id, group);
  const merged = new Map<string, GroupedLeg>();
  for (const leg of legs) {
    const a = groupOf.get(leg.from);
    const b = groupOf.get(leg.to);
    if (!a || !b || a === b) continue;
    const k = [[a.id, b.id].sort().join("-"), MODE_CLASS(leg.mode)].join(":");
    const known = merged.get(k);
    if (known) {
      known.days = [...new Set([...known.days, ...leg.days])];
      if (modeRank(leg.mode) < modeRank(known.mode)) known.mode = leg.mode;
      continue;
    }
    merged.set(k, {
      days: [...leg.days],
      mode: leg.mode,
      path: leg.mode === "flight" ? greatCircle(a.coords, b.coords) : [a.coords, b.coords],
    });
  }
  return [...merged.values()];
}

/** The lowest zoom (in half steps, from `from`) at which the point has a group to itself. */
export function zoomToSeparate(points: MapPoint[], id: string, from: number, max = 18) {
  // Labels do not matter here, so no areas are passed.
  for (let z = from; z < max; z += 0.5) {
    const group = groupPoints(points, z).find((g) => g.members.some((m) => m.id === id));
    if (group && group.members.length === 1) return z;
  }
  return max;
}
