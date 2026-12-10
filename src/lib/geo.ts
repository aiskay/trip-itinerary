import type { Day, LngLat, MapArea, Photo, Stop, TransportMode, Trip } from "../types/trip";
import { stopKind, type StopKind } from "./category";
import { flightEndOf, flightOf, stayOf } from "./stop";
import { elapsedMinutes, formatDate, formatDuration } from "./time";

/**
 * Turns the itinerary into what the map draws: one point per distinct place and one leg
 * per move between two positioned stops. Positions come from the data only (place.coords,
 * stay.coords, airports, stop.at); nothing is geocoded at run time.
 */

export type PointKind = "stay" | "airport" | "sight" | "stop";

/** One stop at a point. `seq` is the stop's place in the whole itinerary, for sorting. */
export type Visit = {
  day: number;
  time?: string;
  title: string;
  seq: number;
  /** What the stop is (its icon and colour on the map's pins and lists). */
  kind: StopKind;
  /** Minutes spent there (`place.stay`). */
  stay?: number;
};

export type MapPoint = {
  id: string;
  coords: LngLat;
  kind: PointKind;
  name: string;
  /** Shorter name for the zoomed-out map: the city of an airport ("リマ"), else the name. */
  short: string;
  /** The place's photo, for the day map's pins and list. */
  photo?: Photo;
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
  /** The stops at either end: when the leg leaves and arrives. */
  depart: { day: number; time?: string };
  arrive: { day: number; time?: string };
  /** The flight's number when the leg is one flight ("LA 2469"). */
  flight?: string;
  /** Minutes on the way: the flight's time, else the moves' durations added up (when all are known). */
  duration?: number;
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
): { coords: LngLat; kind: PointKind; name: string; short: string; photo?: Photo } | undefined {
  if (stop.place?.coords) {
    const { coords, name, photo } = stop.place;
    return { coords, kind: "sight", name, short: name, photo };
  }
  if (stop.at) return { coords: stop.at, kind: "stop", name: stop.title, short: stop.title };
  const stay = stayOf(trip, stop);
  if (stay?.coords) {
    return { coords: stay.coords, kind: "stay", name: stay.name, short: stay.name };
  }
  const end = flightEndOf(trip, stop);
  const coords = end && trip.airports?.[end.code];
  if (end && coords) {
    // The map names an airport by its city: "ラパス（エル・アルト）" → "ラパス".
    const city = end.airport.replace(/（.*）$/, "");
    return { coords, kind: "airport", name: `${end.code} ${end.airport}`, short: city };
  }
  return undefined;
}

const key = ([lng, lat]: LngLat) => `${lng.toFixed(4)},${lat.toFixed(4)}`;

export function tripGeometry(trip: Trip): TripGeometry {
  const points = new Map<string, MapPoint>();
  const legs: MapLeg[] = [];
  let last: { id: string; coords: LngLat; day: number; stop: Stop } | undefined;
  let modes: TransportMode[] = [];
  let minutes: (number | undefined)[] = [];
  let seq = 0;

  trip.days.forEach((day, i) => {
    const dayNumber = i + 1;
    for (const entry of day.entries) {
      if (entry.kind === "move") {
        modes.push(entry.mode);
        minutes.push(entry.duration);
        continue;
      }
      const pos = position(trip, entry);
      if (!pos) continue;

      const k = key(pos.coords);
      let point = points.get(k);
      const visit: Visit = {
        day: dayNumber,
        time: entry.time,
        title: entry.title,
        seq: seq++,
        kind: stopKind(trip, entry),
        stay: entry.place?.stay,
      };
      if (!point) {
        point = { id: `p${points.size}`, ...pos, visits: [visit] };
        points.set(k, point);
      } else {
        point.visits.push(visit);
        const photo = point.photo ?? pos.photo;
        if (KIND_RANK[pos.kind] < KIND_RANK[point.kind]) Object.assign(point, pos);
        point.photo = photo;
      }

      if (last && last.id !== point.id) {
        const mode = MODE_RANK.find((m) => modes.includes(m)) ?? "unknown";
        const flight = mode === "flight" ? flightOf(trip, entry) : undefined;
        const sameFlight = flight && flightOf(trip, last.stop)?.id === flight.id;
        legs.push({
          days: [...new Set([last.day, dayNumber])],
          mode,
          from: last.id,
          to: point.id,
          path:
            mode === "flight" ? greatCircle(last.coords, pos.coords) : [last.coords, pos.coords],
          depart: { day: last.day, time: last.stop.time },
          arrive: { day: dayNumber, time: entry.time },
          flight: sameFlight ? flight.number : undefined,
          duration: sameFlight
            ? elapsedMinutes(flight.from, flight.to)
            : minutes.length > 0 && minutes.every((m) => m !== undefined)
              ? minutes.reduce((a, b) => a + b, 0)
              : undefined,
        });
      }
      last = { id: point.id, coords: point.coords, day: dayNumber, stop: entry };
      modes = [];
      minutes = [];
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

/** Whether a point lies inside a box (west-south, east-north). */
export function contains([[w, s], [e, n]]: [LngLat, LngLat], [lng, lat]: LngLat) {
  return lng >= w && lng <= e && lat >= s && lat <= n;
}

const size = ([[w, s], [e, n]]: [LngLat, LngLat]) => (e - w) * (n - s);

/** Points visited on the given day. */
export function pointsOfDay(geometry: TripGeometry, day: number) {
  return geometry.points.filter((p) => p.visits.some((v) => v.day === day));
}

/**
 * The box a day's map is framed on: the day's own stops, since the area around it (a whole city
 * region) is far wider than a day spent in one park. The area only frames a day with no stop.
 */
export function dayFrame(geometry: TripGeometry, day: number, area?: { bounds: [LngLat, LngLat] }) {
  return boundsOf(pointsOfDay(geometry, day).map((p) => p.coords)) ?? area?.bounds;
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
 * 縮尺ごとに、画面上で近い点を 1 つの点にまとめる（地図の線は TripMap がまとめた点どうしを結び直す）。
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
      label: point.short,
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

/* ---------- 地図の 2 つの見方 ----------
 * 旅のルート: 飛行機と、地域をまたぐ列車・長いバスや船だけ。番号は旅全体の移動の順。
 * 日ごとの予定: その日に訪れる地点だけ。番号は訪れる順で、シートの一覧と同じ。
 */

/** Kilometres between two positions along the earth's surface. */
export function distanceKm([l1, p1]: LngLat, [l2, p2]: LngLat) {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((p2 - p1) * rad) / 2) ** 2 +
    Math.cos(p1 * rad) * Math.cos(p2 * rad) * Math.sin(((l2 - l1) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

/** A leg on the route view, numbered across the whole trip (1, 2, 3…). */
export type RouteLeg = MapLeg & { n: number };

/** How far (straight line) a train, bus or boat must go to count as a move between places. */
const MIN_KM: Partial<Record<LegMode, number>> = { train: 15, bus: 40, boat: 40 };

/**
 * The big moves: every flight, trains of 15 km or more (a valley railway, not a city tram), and
 * buses or boats of 40 km or more. Taxis, cars, walks and trams stay on the day maps.
 */
export function routeLegs(geometry: TripGeometry): RouteLeg[] {
  const at = new Map(geometry.points.map((p) => [p.id, p.coords]));
  return geometry.legs
    .filter((leg) => {
      if (leg.mode === "flight") return true;
      const min = MIN_KM[leg.mode];
      if (min === undefined) return false;
      const a = at.get(leg.from);
      const b = at.get(leg.to);
      return !!a && !!b && distanceKm(a, b) >= min;
    })
    .map((leg, i) => ({ ...leg, n: i + 1 }));
}

/**
 * Areas worth zooming the route view to: those that hold three or more of the big moves end to
 * end, but not all of them (that would be the whole route again). ペルーとボリビア, not クスコ.
 */
export function routeAreas(geometry: TripGeometry, areas: MapArea[]) {
  const legs = routeLegs(geometry);
  const at = new Map(geometry.points.map((p) => [p.id, p.coords]));
  const holds = (area: MapArea, id: string) => {
    const c = at.get(id);
    return !!c && contains(area.bounds, c);
  };
  return areas.filter((area) => {
    const inside = legs.filter((l) => holds(area, l.from) && holds(area, l.to)).length;
    return inside >= 3 && inside < legs.length;
  });
}

/**
 * The name a point goes by on the route view and in its list: an airport by its city, a hotel
 * by the smallest map area around it (クスコ), anything else by its own name.
 */
/** placeName by point id; empty for an id not on the map. */
export function pointName(geometry: TripGeometry, id: string, areas: MapArea[] = []) {
  const point = geometry.points.find((p) => p.id === id);
  return point ? placeName(point, areas) : "";
}

export function placeName(point: MapPoint, areas: MapArea[] = []) {
  if (point.kind !== "stay") return point.short;
  const area = areas
    .filter((a) => contains(a.bounds, point.coords))
    .sort((a, b) => size(a.bounds) - size(b.bounds))[0];
  return area?.name ?? point.short;
}

/** One numbered stop of a day: its point, its visit and its number in the day's order. */
export type DayStop = { point: MapPoint; visit: Visit; n: number };

/** The positioned stops of a day, in order, numbered from 1. */
export function dayStops(geometry: TripGeometry, day: number): DayStop[] {
  return geometry.points
    .flatMap((point) =>
      point.visits.filter((v) => v.day === day).map((visit) => ({ point, visit })),
    )
    .sort((a, b) => a.visit.seq - b.visit.seq)
    .map((stop, i) => ({ ...stop, n: i + 1 }));
}

/** The day's own moves: both ends visited that day, flights left out (they belong to the route). */
export function dayLegs(geometry: TripGeometry, day: number) {
  const visited = new Set(pointsOfDay(geometry, day).map((p) => p.id));
  return geometry.legs.filter(
    (leg) =>
      leg.mode !== "flight" &&
      leg.days.includes(day) &&
      visited.has(leg.from) &&
      visited.has(leg.to),
  );
}

/** Numbers of a group of stops, short: "2", "2–3", "2–4", "2,7". */
export function numberLabel(numbers: number[]) {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b);
  const runs: [number, number][] = [];
  for (const n of sorted) {
    const run = runs.at(-1);
    if (run && n === run[1] + 1) run[1] = n;
    else runs.push([n, n]);
  }
  return runs.map(([a, b]) => (a === b ? `${a}` : `${a}–${b}`)).join(",");
}

/** Id of a route leg in the map's selection (point ids are "p0", "p1"…). */
export const legKey = (n: number) => `leg-${n}`;

/** When a route leg leaves, its flight and how long it takes ("4月25日（日） 08:35", "OB 302", "1時間"), set apart by ideographic spaces. */
export function legSummary(trip: Trip, leg: MapLeg) {
  const date = trip.days[leg.depart.day - 1]?.date;
  const when = [date && formatDate(date), leg.depart.time].filter(Boolean).join(" ");
  return [when, leg.flight, leg.duration !== undefined && formatDuration(leg.duration)]
    .filter(Boolean)
    .join("　");
}
