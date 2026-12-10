import {
  AttributionControl,
  GeolocateControl,
  Map as MapLibre,
  Marker,
  Popup,
  type GeoJSONSource,
  type LngLatBoundsLike,
  type PositionAnchor,
} from "maplibre-gl";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CATEGORY_OF, type StopKind } from "../../lib/category";
import {
  boundsOf,
  contains,
  dayLegs,
  dayStops,
  groupPoints,
  legKey,
  legSummary,
  numberLabel,
  placeName,
  pointName,
  routeLegs,
  type MapGroup,
  type MapPoint,
  type RouteLeg,
  type TripGeometry,
} from "../../lib/geo";
import { prefersReducedMotion, useMedia } from "../../lib/media";
import { routeHref } from "../../lib/route";
import { dayLabel } from "../../lib/time";
import type { LngLat, MapArea, Photo as PhotoData, Trip } from "../../types/trip";
import { Photo } from "../Photo";
import { Tile } from "../Tile";
import { MapFrame } from "./MapFrame";
import { createBaseMap, supportsWebGL, themeColors } from "./shared";

/** Stacking of the markers. */
const LAYER = { arrow: 1, city: 2, leg: 3, pin: 4 } as const;

/** Zoom rounded to half steps: the overlay is rebuilt only when it changes. */
const step = (zoom: number) => Math.round(zoom * 2) / 2;

/** 旅のルート (the big moves, numbered across the trip) or 日ごとの予定 (one day's stops). */
export type MapMode = "route" | "day";

export type TripMapProps = {
  trip: Trip;
  geometry: TripGeometry;
  mode: MapMode;
  /** The day drawn in day mode (1-based). */
  day?: number;
  /** Bounds to frame. Undefined frames the whole route, or in day mode the day's stops. */
  frame?: [LngLat, LngLat];
  /** Changed to frame the same view again (its pill pressed again after the map was moved). */
  refit?: number;
  /** Id of the open bubble: a point ("p3") or a route leg ("leg-4", see legKey). */
  selected?: string;
  onSelect?: (id: string | undefined) => void;
  /** Room covered by panels over the map (the sheet), kept clear when framing. In px. */
  inset?: { bottom?: number; left?: number };
  /** Accessible name of the map region. */
  label: string;
  className?: string;
};

/**
 * 地図。旅程から作った点と線（src/lib/geo.ts）を、色付きの背景（OpenFreeMap）の上に描く。
 * 線は旅の色、順番の番号は灰色の丸、日ごとの予定のピンは予定の種類の色（写真か札）。
 * 背景の地図は通信が必要。通信がなくても、線と地点は描いたまま案内を出す。
 * 端末のライトとダークが切り替わったら作り直す。
 */
export default function TripMap(props: TripMapProps) {
  const dark = useMedia("(prefers-color-scheme: dark)");
  return <ThemedMap key={dark ? "dark" : "light"} dark={dark} {...props} />;
}

/* ---------- 描くもの ---------- */

type Side = "t" | "r" | "b" | "l";

type Item =
  | {
      key: string;
      type: "city";
      at: LngLat;
      group: MapGroup;
      label: string;
      /** Where the name sits; none when there is no room for it (the button keeps the name). */
      side?: Side;
    }
  | {
      key: string;
      type: "leg";
      at: LngLat;
      leg: RouteLeg;
      label: string;
      /** Direction on screen (deg, clockwise from east). None for a round trip. */
      angle?: number;
      title: string;
    }
  | {
      key: string;
      type: "pin";
      at: LngLat;
      group: MapGroup;
      lead: MapPoint;
      numbers: string;
      name: string;
      kind: StopKind;
      photo?: PhotoData;
    }
  | { key: string; type: "arrow"; at: LngLat; angle: number };

type Line = { line: "air" | "ground" | "foot"; path: LngLat[] };
/** An invisible box over a marker, so the base map's names keep off it. */
type Block = { at: LngLat; size: number; anchor: "center" | "bottom" };
type Overlay = { items: Item[]; lines: Line[]; blocks: Block[]; groups: MapGroup[] };
/**
 * What shows of the map: the corners of the part outside the panels, and the boxes of the map's
 * controls in it (longitudes as the map gives them, so a view across 180° goes past it).
 */
type View = { rect: [LngLat, LngLat]; avoid: [LngLat, LngLat][] };

const rad = Math.PI / 180;

/** Web Mercator position in world units (0–1). */
function merc([lng, lat]: LngLat): [number, number] {
  const s = Math.sin(Math.max(-85, Math.min(85, lat)) * rad);
  return [(lng + 180) / 360, 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)];
}

function unmerc([x, y]: [number, number]): LngLat {
  return [x * 360 - 180, (2 * Math.atan(Math.exp((0.5 - y) * 2 * Math.PI)) - Math.PI / 2) / rad];
}

const lineOf = (mode: string): Line["line"] =>
  mode === "flight" ? "air" : mode === "walk" || mode === "unknown" ? "foot" : "ground";

/**
 * A curve from a to b that bulges to the left of the way of travel (on screen), so a round
 * trip draws as two separate arcs. `bend` 0 is a straight line.
 */
/** `b` moved by whole turns to the short way round from `a`: Tokyo to Los Angeles crosses the Pacific. */
function near(a: LngLat, b: LngLat): LngLat {
  let lng = b[0];
  while (lng - a[0] > 180) lng -= 360;
  while (lng - a[0] < -180) lng += 360;
  return [lng, b[1]];
}

/** The line a flight is drawn (and framed) with: a gentle arc, not the great circle towards the pole. */
const flightArc = (a: LngLat, b: LngLat) => arc(a, b, 0.18, 16).path;

/** The points of a leg as the map frames it: its drawn arc for a flight, else its own path. */
function framedPath(geometry: TripGeometry, leg: RouteLeg) {
  const a = geometry.points.find((p) => p.id === leg.from)?.coords;
  const b = geometry.points.find((p) => p.id === leg.to)?.coords;
  return a && b && leg.mode === "flight" ? flightArc(a, b) : leg.path;
}

function arc(a: LngLat, b: LngLat, bend: number, steps: number) {
  const p = merc(a);
  const q = merc(near(a, b));
  const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
  const c: [number, number] = [(p[0] + q[0]) / 2 + dy * bend, (p[1] + q[1]) / 2 - dx * bend];
  const world: [number, number][] = [];
  // A straight line is cut into steps too: a leg's number is placed along it, not at its ends.
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    world.push([
      u * u * p[0] + 2 * u * t * c[0] + t * t * q[0],
      u * u * p[1] + 2 * u * t * c[1] + t * t * q[1],
    ]);
  }
  return { world, path: world.map(unmerc) };
}

/** Index along `world` at which the curve is `px` screen pixels from its start (or its end). */
function along(world: [number, number][], scale: number, px: number, fromEnd = false) {
  const list = fromEnd ? [...world].reverse() : world;
  const [ox, oy] = list[0];
  for (let i = 1; i < list.length; i++) {
    if (Math.hypot((list[i][0] - ox) * scale, (list[i][1] - oy) * scale) >= px) {
      return fromEnd ? list.length - 1 - i : i;
    }
  }
  return fromEnd ? 0 : list.length - 1;
}

/** Screen direction of the curve at index i, in degrees clockwise from east. */
function angleAt(world: [number, number][], i: number) {
  const a = world[Math.max(0, i - 1)];
  const b = world[Math.min(world.length - 1, i + 1)];
  return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
}

function inside(frame: [LngLat, LngLat] | undefined, coords: LngLat) {
  return !frame || contains(frame, coords);
}

/**
 * 旅のルート: 飛行機は破線の弧、列車などは実線。番号の丸は旅全体の移動の順で、外側の三角が進む向き。
 * 近い都市は 1 つにまとめ、まとめた点の中で終わる移動は描かない（一覧には残る）。
 * 画面の上で短い往復は、1 本の線と「7–8」の番号にまとめる。
 */
function buildRoute(
  geometry: TripGeometry,
  legs: RouteLeg[],
  zoom: number,
  areas: MapArea[],
  frame?: [LngLat, LngLat],
  view?: View,
): Overlay {
  const ends = new Set(legs.flatMap((leg) => [leg.from, leg.to]));
  const groups = groupPoints(
    geometry.points.filter((p) => ends.has(p.id)),
    zoom,
    areas,
    30,
  );
  const groupOf = new Map<string, MapGroup>();
  for (const g of groups) for (const m of g.members) groupOf.set(m.id, g);
  const scale = 512 * 2 ** zoom;
  const pair = (a: MapGroup, b: MapGroup) => [a.id, b.id].sort().join("|");

  const shown = legs.flatMap((leg) => {
    const a = groupOf.get(leg.from);
    const b = groupOf.get(leg.to);
    return a && b && a !== b ? [{ leg, a, b }] : [];
  });
  const pairs = new Map<string, number>();
  for (const { a, b } of shown) pairs.set(pair(a, b), (pairs.get(pair(a, b)) ?? 0) + 1);

  const name = (g: MapGroup) => (g.members.length > 1 ? g.label : placeName(g.members[0], areas));
  const px = (c: LngLat | [number, number], world = false): [number, number] => {
    const [x, y] = world ? (c as [number, number]) : merc(c as LngLat);
    return [x * scale, y * scale];
  };
  const dots = groups.map((g) => px(g.coords));
  const badges: [number, number][] = [];
  const clear = (at: [number, number]) =>
    Math.min(
      ...dots.map((d) => Math.hypot(d[0] - at[0], d[1] - at[1]) - 22),
      ...badges.map((d) => Math.hypot(d[0] - at[0], d[1] - at[1]) - 30),
      Infinity,
    );

  const items: Item[] = [];
  const lines: Line[] = [];
  const headings = new Map<string, [number, number][]>();
  const head = (g: MapGroup, dx: number, dy: number) =>
    headings.set(g.id, [...(headings.get(g.id) ?? []), [dx, dy]]);

  for (let i = 0; i < shown.length; i++) {
    const { leg, a, b } = shown[i];
    const next = shown[i + 1];
    // Measured the short way round, like the arc: a flight over the Pacific heads east from Tokyo.
    const [pa, pb] = [px(a.coords), px(near(a.coords, b.coords))];
    const [dx, dy] = [pb[0] - pa[0], pb[1] - pa[1]];
    const length = Math.hypot(dx, dy);
    head(a, dx, dy);
    head(b, -dx, -dy);
    if (next && next.a === b && next.b === a && length < 90) {
      // A short round trip (クスコとマチュピチュ村): one line, both numbers, no direction.
      const { path, world } = arc(a.coords, b.coords, 0, 1);
      lines.push({ line: lineOf(leg.mode), path });
      const mid = [(world[0][0] + world[1][0]) / 2, (world[0][1] + world[1][1]) / 2] as [
        number,
        number,
      ];
      badges.push(px(mid, true));
      items.push({
        key: legKey(leg.n),
        type: "leg",
        at: unmerc(mid),
        leg,
        label: `${leg.n}–${next.leg.n}`,
        title: `移動${leg.n}と${next.leg.n}: ${name(a)}と${name(b)}の往復`,
      });
      i++;
      continue;
    }
    // Flights curve; a ground leg curves only when it is driven both ways. Short curves bend
    // more, so a round trip's two arcs stay apart on screen.
    const roundTrip = (pairs.get(pair(a, b)) ?? 0) > 1;
    const base = leg.mode === "flight" ? 0.18 : roundTrip ? 0.12 : 0;
    const bend = base && Math.min(0.5, Math.max(base, 34 / Math.max(length, 1)));
    const { path, world } = arc(a.coords, b.coords, bend, 64);
    lines.push({ line: lineOf(leg.mode), path });
    // A leg coming from (or going to) outside the framed area carries its number near the end
    // that is on screen; others in the middle, moved along the line off cities and numbers.
    const [inA, inB] = [inside(frame, a.coords), inside(frame, b.coords)];
    const last = world.length - 1;
    let at: number;
    if (!inA && inB) at = along(world, scale, 64, true);
    else if (inA && !inB) at = along(world, scale, 44);
    else {
      const tries = [0.5, 0.4, 0.6, 0.32, 0.68, 0.25, 0.75].map((t) => Math.round(t * last));
      at =
        tries.find((t) => clear(px(world[t], true)) >= 0) ??
        tries.reduce((best, t) =>
          clear(px(world[t], true)) > clear(px(world[best], true)) ? t : best,
        );
    }
    badges.push(px(world[at], true));
    items.push({
      key: legKey(leg.n),
      type: "leg",
      at: unmerc(world[at]),
      leg,
      label: String(leg.n),
      angle: angleAt(world, at),
      title: `移動${leg.n}: ${name(a)}から${name(b)}`,
    });
  }

  // City names: on the side away from the lines, else any side with room, else left out.
  type Box = [number, number, number, number];
  const hit = (p: Box, q: Box) => p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3];
  const square = ([x, y]: [number, number], r: number): Box => [x - r, y - r, x + r, y + r];
  const obstacles: Box[] = [...dots.map((d) => square(d, 9)), ...badges.map((d) => square(d, 14))];
  const labels: Box[] = [];
  // A name must show whole: inside the visible part and off the map's controls. The view may
  // be a copy of the world to either side, so a box is tried there too.
  const boxOf = ([nw, se]: [LngLat, LngLat]): Box => [...px(nw), ...px(se)];
  const edge = view && boxOf(view.rect);
  const controls = view?.avoid.map(boxOf) ?? [];
  const onScreen = (b: Box) =>
    !edge ||
    [-scale, 0, scale].some((k) => {
      const c: Box = [b[0] + k, b[1], b[2] + k, b[3]];
      return (
        c[0] >= edge[0] &&
        c[2] <= edge[2] &&
        c[1] >= edge[1] &&
        c[3] <= edge[3] &&
        !controls.some((o) => hit(c, o))
      );
    });
  const boxAt = ([x, y]: [number, number], side: Side, w: number): Box =>
    side === "r"
      ? [x + 13, y - 11, x + 13 + w, y + 11]
      : side === "l"
        ? [x - 13 - w, y - 11, x - 13, y + 11]
        : side === "b"
          ? [x - w / 2, y + 11, x + w / 2, y + 33]
          : [x - w / 2, y - 33, x + w / 2, y - 11];

  const blocks: Block[] = [];
  groups.forEach((g, i) => {
    const [sx, sy] = (headings.get(g.id) ?? []).reduce(
      ([x, y], [dx, dy]) => {
        const len = Math.hypot(dx, dy) || 1;
        return [x + dx / len, y + dy / len];
      },
      [0, 0],
    );
    const away: Side = Math.abs(sx) > Math.abs(sy) ? (sx > 0 ? "l" : "r") : sy > 0 ? "t" : "b";
    const label = name(g);
    const w = label.length * 13 + 18;
    const order = [away, ...(["b", "r", "l", "t"] as Side[]).filter((x) => x !== away)];
    const shows = (side: Side) => {
      const box = boxAt(dots[i], side, w);
      return onScreen(box) && !labels.some((l) => hit(box, l));
    };
    const free = (side: Side) =>
      shows(side) && !obstacles.some((o) => hit(boxAt(dots[i], side, w), o));
    // Over a line's number rather than nowhere; never over another name or off screen.
    const side = order.find(free) ?? order.find(shows);
    if (side) {
      const box = boxAt(dots[i], side, w);
      labels.push(box);
      // Keep the base map's names off the label too: a row of small blocks along it.
      const count = Math.ceil((box[2] - box[0]) / 22);
      for (let k = 0; k < count; k++) {
        const x = box[0] + 11 + k * ((box[2] - box[0] - 22) / Math.max(count - 1, 1));
        const y = (box[1] + box[3]) / 2;
        blocks.push({ at: unmerc([x / scale, y / scale]), size: 0.7, anchor: "center" });
      }
    }
    items.unshift({ key: `city-${g.id}`, type: "city", at: g.coords, group: g, label, side });
    blocks.push({ at: g.coords, size: 1.4, anchor: "center" });
  });
  return { items, lines, blocks, groups };
}

/**
 * 日ごとの予定: その日に訪れる地点だけ。ピンは写真か種類の札で、番号は訪れる順（一覧と同じ）。
 * 近い地点は 1 つのピンにまとめて「2–3」。線はその日の小さな移動だけで、途中に向きの矢印。
 */
function buildDay(geometry: TripGeometry, day: number, zoom: number): Overlay {
  const stops = dayStops(geometry, day);
  const points = [...new Map(stops.map((s) => [s.point.id, s.point])).values()];
  const groups = groupPoints(points, zoom, [], 46);
  const groupOf = new Map<string, MapGroup>();
  for (const g of groups) for (const m of g.members) groupOf.set(m.id, g);
  const scale = 512 * 2 ** zoom;

  const items: Item[] = [];
  const blocks: Block[] = [];
  for (const g of groups) {
    const lead = g.members.find((m) => m.photo) ?? g.members[0];
    const first = stops.find((s) => s.point === lead);
    const numbers = numberLabel(stops.filter((s) => g.members.includes(s.point)).map((s) => s.n));
    items.push({
      key: `pin-${g.id}`,
      type: "pin",
      at: g.coords,
      group: g,
      lead,
      numbers,
      name: g.members.length > 1 ? g.label : lead.short,
      kind: first?.visit.kind ?? "other",
      photo: lead.photo,
    });
    blocks.push({ at: g.coords, size: lead.photo ? 2.9 : 1.6, anchor: "bottom" });
  }

  const lines: Line[] = [];
  const seen = new Map<string, { a: MapGroup; b: MapGroup; line: Line["line"]; both: boolean }>();
  for (const leg of dayLegs(geometry, day)) {
    const a = groupOf.get(leg.from);
    const b = groupOf.get(leg.to);
    if (!a || !b || a === b) continue;
    const k = [a.id, b.id].sort().join("|");
    const known = seen.get(k);
    if (known) {
      if (known.a !== a) known.both = true;
      continue;
    }
    seen.set(k, { a, b, line: lineOf(leg.mode), both: false });
  }
  for (const { a, b, line, both } of seen.values()) {
    lines.push({ line, path: [a.coords, b.coords] });
    const [pa, pb] = [merc(a.coords), merc(b.coords)];
    const length = Math.hypot((pb[0] - pa[0]) * scale, (pb[1] - pa[1]) * scale);
    // Arrows show the way on one-way legs long enough to hold one; a there-and-back has none.
    if (both || length < 96) continue;
    items.push({
      key: `arrow-${a.id}-${b.id}`,
      type: "arrow",
      at: unmerc([(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2]),
      angle: (Math.atan2(pb[1] - pa[1], pb[0] - pa[0]) * 180) / Math.PI,
    });
  }
  // Arrows under the pins.
  items.sort((x, y) => Number(x.type === "pin") - Number(y.type === "pin"));
  return { items, lines, blocks, groups };
}

/* ---------- 地図 ---------- */

function ThemedMap({
  dark,
  trip,
  geometry,
  mode,
  day,
  frame,
  refit,
  selected,
  onSelect,
  inset,
  label,
  className,
}: TripMapProps & { dark: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibre | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const markers = useRef(new Map<string, Marker>());
  /** Elements of the placed markers by item key: React draws each item into its own. */
  const [slots, setSlots] = useState<Map<string, HTMLElement>>(() => new Map());
  const onSelectRef = useRef(onSelect);
  /** targetKey the map was created framing (the camera effect skips it once). */
  const createdOn = useRef<string>(undefined);
  const insetRef = useRef(inset);
  const [ready, setReady] = useState(false);
  const [webgl] = useState(supportsWebGL);
  const [offline, setOffline] = useState(false);
  const [zoom, setZoom] = useState<number>();
  const [view, setView] = useState<View>();
  const areas = useMemo(() => trip.mapAreas ?? [], [trip.mapAreas]);
  const legs = useMemo(() => routeLegs(geometry), [geometry]);

  // What the map frames: the area asked for, else the whole route or the day's stops. The route
  // is framed by the arcs it draws (they bulge past their ends), not by the great circles, which
  // reach far towards the poles.
  const whole = useMemo(() => {
    const at = new Map(geometry.points.map((p) => [p.id, p.coords]));
    return boundsOf([
      ...geometry.points.map((p) => p.coords),
      ...legs.flatMap((leg) => {
        const [a, b] = [at.get(leg.from), at.get(leg.to)];
        return a && b && leg.mode === "flight" ? flightArc(a, b) : [];
      }),
    ]);
  }, [geometry, legs]);
  const target = frame ?? whole;
  const framingWhole = !frame && mode === "route";

  useEffect(() => {
    onSelectRef.current = onSelect;
    insetRef.current = inset;
  });

  // Create the map once. Later prop changes move the camera or redraw the overlay instead.
  useEffect(() => {
    const el = container.current;
    if (!el || !webgl) return;
    const map = createBaseMap(
      {
        dark,
        container: el,
        // Added below, so a sheet over the map can lift it (map.css).
        attributionControl: false,
      },
      () => setOffline(true),
    );
    // The panel over the map is the map's own padding: MapLibre then keeps only the part that
    // shows inside the world, and the empty space past the poles may sit under the sheet.
    const room = padding(el, mode, framingWhole, insetRef.current);
    map.setPadding(room.map);
    if (target) {
      map.fitBounds(target as LngLatBoundsLike, { padding: room.fit, maxZoom: 15, animate: false });
      createdOn.current = JSON.stringify([target, mode]);
    }
    map.addControl(new AttributionControl({ compact: true }), "bottom-right");
    map.addControl(
      new GeolocateControl({
        positionOptions: { enableHighAccuracy: true },
        trackUserLocation: true,
      }),
      "top-right",
    );
    map.on("load", () => {
      addLayers(map, themeColors());
      // A tap on the map itself (not on a pin) closes the bubble.
      map.on("click", (event) => {
        const target = event.originalEvent.target as Element | null;
        if (target?.closest(".maplibregl-marker, .maplibregl-popup")) return;
        onSelectRef.current?.(undefined);
      });
      // A pinch or wheel redraws as it goes; the camera's own moves (fitBounds, easeTo) only once
      // they end, not at every half step on the way.
      map.on("zoom", (event) => {
        if (event.originalEvent) setZoom(step(map.getZoom()));
      });
      map.on("zoomend", () => setZoom(step(map.getZoom())));
      setZoom(step(map.getZoom()));
      // Where the city names may go follows what is on screen.
      const look = () => {
        const next = viewOf(map);
        setView((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
      };
      map.on("moveend", look);
      look();
      setReady(true);
    });
    mapRef.current = map;
    const placed = markers.current;
    return () => {
      for (const marker of placed.values()) marker.remove();
      placed.clear();
      map.remove();
      mapRef.current = null;
    };
    // The map is created once per mount; the effects below follow the props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The view (where city names may go) and the frame shape the route only: the day view is not
  // rebuilt when the map pans.
  const routeFrame = mode === "route" ? frame : undefined;
  const routeView = mode === "route" ? view : undefined;
  const overlay = useMemo<Overlay | undefined>(() => {
    if (zoom === undefined) return undefined;
    if (mode === "day") return day ? buildDay(geometry, day, zoom) : undefined;
    return buildRoute(geometry, legs, zoom, areas, routeFrame, routeView);
  }, [zoom, mode, day, geometry, legs, areas, routeFrame, routeView]);

  // Lines and the invisible blocks under the markers.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    void (map.getSource("trip-lines") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: (overlay?.lines ?? []).map(({ line, path }) => ({
        type: "Feature",
        properties: { line },
        geometry: { type: "LineString", coordinates: path },
      })),
    });
    void (map.getSource("trip-blocks") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: (overlay?.blocks ?? []).map(({ at, size, anchor }) => ({
        type: "Feature",
        properties: { size, anchor },
        geometry: { type: "Point", coordinates: at },
      })),
    });
  }, [ready, overlay]);

  // Markers: one MapLibre marker per item; React draws into its element through a portal.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const items = overlay?.items ?? [];
    const keep = new Set(items.map((item) => item.key));
    let changed = false;
    for (const [key, marker] of markers.current) {
      if (keep.has(key)) continue;
      marker.remove();
      markers.current.delete(key);
      changed = true;
    }
    for (const item of items) {
      const known = markers.current.get(item.key);
      if (known) {
        known.setLngLat(item.at);
        continue;
      }
      const pin = item.type === "pin";
      const element = document.createElement("div");
      // Numbers above city names and lines' arrows, pins above everything: markers added later
      // would otherwise cover earlier ones.
      element.style.zIndex = String(LAYER[item.type]);
      const marker = new Marker({
        element,
        anchor: (pin ? "bottom" : "center") as PositionAnchor,
        offset: pin ? [0, -6] : [0, 0],
      })
        .setLngLat(item.at)
        .addTo(map);
      markers.current.set(item.key, marker);
      changed = true;
    }
    // The portals only need new slots when a marker came or went.
    if (changed) {
      setSlots(new Map([...markers.current].map(([key, marker]) => [key, marker.getElement()])));
    }
  }, [ready, overlay]);

  // Camera: frame the requested area or day, and again when `refit` changes. The box the map was
  // created on is framed already.
  const targetKey = JSON.stringify([target, mode]);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !target || !container.current) return;
    if (createdOn.current === targetKey) {
      createdOn.current = undefined;
      return;
    }
    createdOn.current = undefined;
    const room = padding(container.current, mode, framingWhole, insetRef.current);
    map.setPadding(room.map);
    map.fitBounds(target as LngLatBoundsLike, {
      padding: room.fit,
      maxZoom: 15,
      duration: prefersReducedMotion() ? 0 : 900,
    });
    // targetKey stands in for target, whose identity changes on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, targetKey, refit]);

  // The sheet snapped to another height: the visible part moves, and the map's centre with it.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !container.current) return;
    const room = padding(container.current, mode, framingWhole, inset);
    const now = map.getPadding();
    if (now.bottom === room.map.bottom && now.left === room.map.left) return;
    map.easeTo({ padding: room.map, duration: prefersReducedMotion() ? 0 : 300 });
    // Only the panel's size matters here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, inset?.bottom, inset?.left]);

  // Bubble for the selected point or leg.
  useEffect(() => {
    const map = mapRef.current;
    const previous = popupRef.current;
    popupRef.current = null;
    previous?.remove();
    if (!ready || !map || !selected || !container.current) return;
    const leg = legs.find((l) => legKey(l.n) === selected);
    const point = leg ? undefined : geometry.points.find((p) => p.id === selected);
    if (!leg && !point) return;

    const item = overlay?.items.find((i) =>
      leg
        ? i.type === "leg" && i.leg.n === leg.n
        : (i.type === "pin" || i.type === "city") &&
          i.group.members.some((m) => m.id === point!.id),
    );
    const pinned = item?.type === "pin" && item.group.members.length === 1;
    const path = leg ? framedPath(geometry, leg) : undefined;
    const at = path ? (item?.at ?? path[Math.floor(path.length / 2)]) : point!.coords;
    const h = item?.type === "pin" ? (item.photo ? 100 : 58) : 18;
    popupRef.current = new Popup({
      closeButton: false,
      closeOnClick: false,
      maxWidth: "280px",
      offset: {
        center: [0, 0],
        top: [0, 10],
        "top-left": [0, 10],
        "top-right": [0, 10],
        bottom: [0, -h],
        "bottom-left": [0, -h],
        "bottom-right": [0, -h],
        left: [24, -h / 2],
        right: [-24, -h / 2],
      },
      className: "trip-popup",
    })
      .setLngLat(at)
      .setDOMContent(leg ? legBubble(trip, geometry, leg, areas) : bubble(trip, point!))
      .addTo(map);

    // A move is framed whole, both ends in view: its number alone sits mid-arc, often over the
    // sea. A place chosen from the list while hidden in a group (or off screen) is brought in.
    const reduced = prefersReducedMotion();
    if (path) {
      map.fitBounds(boundsOf(path) as LngLatBoundsLike, {
        padding: padding(container.current, mode, false, insetRef.current).fit,
        maxZoom: 12,
        duration: reduced ? 0 : 600,
      });
    } else if (point && !pinned && item?.type === "pin") {
      map.fitBounds(boundsOf(item.group.members.map((m) => m.coords)) as LngLatBoundsLike, {
        padding: padding(container.current, mode, false, insetRef.current).fit,
        maxZoom: 17,
        duration: reduced ? 0 : 600,
      });
    } else if (!map.getBounds().contains(at)) {
      map.easeTo({ center: at, duration: reduced ? 0 : 600 });
    }
    // The overlay changes with every zoom step; the bubble only follows the selection.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, selected, geometry, trip, legs, mode, day]);

  /** A grouped marker zooms in until its points come apart; a single one opens its bubble. */
  const choose = (group: MapGroup) => {
    const map = mapRef.current;
    if (group.members.length > 1 && map && container.current) {
      onSelect?.(undefined);
      map.fitBounds(boundsOf(group.members.map((m) => m.coords)) as LngLatBoundsLike, {
        padding: padding(container.current, mode, false, insetRef.current).fit,
        maxZoom: 17,
        duration: prefersReducedMotion() ? 0 : 600,
      });
      return;
    }
    onSelect?.(group.members[0].id);
  };

  return (
    <>
      <MapFrame
        mapRef={container}
        webgl={webgl}
        label={label}
        unsupported="この端末は地図の表示に非対応。旅程の各予定からマップアプリを開ける。"
        offline={offline}
        offlineNote="オフラインのため背景の地図は非表示。ルートと地点のみ表示。"
        className={className}
        noteClassName="map-note md:right-auto md:max-w-[360px]"
      />
      {overlay?.items.map((item) => {
        const slot = slots.get(item.key);
        return (
          slot &&
          createPortal(
            <ItemView
              item={item}
              selected={selected}
              onChoose={choose}
              onLeg={(n) => onSelect?.(legKey(n))}
            />,
            slot,
            item.key,
          )
        );
      })}
    </>
  );
}

function ItemView({
  item,
  selected,
  onChoose,
  onLeg,
}: {
  item: Item;
  selected?: string;
  onChoose: (group: MapGroup) => void;
  onLeg: (n: number) => void;
}) {
  switch (item.type) {
    case "city":
      return (
        <button
          type="button"
          className="city hit"
          data-side={item.side}
          aria-label={item.group.members.length > 1 ? `${item.label}を拡大` : item.label}
          onClick={() => onChoose(item.group)}
        >
          <span className="city-dot" />
          {item.side && (
            <span aria-hidden className="pin-label">
              {item.label}
            </span>
          )}
        </button>
      );
    case "leg":
      return (
        <button
          type="button"
          className="leg-n hit"
          aria-label={item.title}
          aria-pressed={selected === legKey(item.leg.n)}
          onClick={() => onLeg(item.leg.n)}
        >
          {item.angle !== undefined && (
            <span aria-hidden className="leg-ptr" style={{ rotate: `${item.angle}deg` }} />
          )}
          <b className="num">{item.label}</b>
        </button>
      );
    case "pin": {
      const pressed = item.group.members.some((m) => m.id === selected);
      return (
        <button
          type="button"
          className={`pin hit ${pressed ? "is-sel" : ""}`}
          data-cat={CATEGORY_OF[item.kind]}
          aria-label={`${item.numbers} ${item.name}${item.group.members.length > 1 ? "を拡大" : ""}`}
          aria-pressed={item.group.members.length > 1 ? undefined : pressed}
          onClick={() => onChoose(item.group)}
        >
          {item.photo ? (
            <span className="pin-photo">
              <Photo photo={item.photo} sizes="84px" alt="" />
              <span aria-hidden className="pin-cap">
                {item.name}
              </span>
            </span>
          ) : (
            <span className="pin-tile">
              <Tile kind={item.kind} />
            </span>
          )}
          <span aria-hidden className="badge">
            {item.numbers}
          </span>
        </button>
      );
    }
    case "arrow":
      return (
        <span aria-hidden className="arrow" style={{ rotate: `${item.angle}deg` }}>
          <svg viewBox="0 0 12 12">
            <path d="M4.2 2.2 8 6l-3.8 3.8" />
          </svg>
        </span>
      );
  }
}

/** The part of the map outside the panels, and the controls over it. */
function viewOf(map: MapLibre): View {
  const el = map.getContainer();
  const { left = 0, bottom = 0 } = map.getPadding();
  const box = el.getBoundingClientRect();
  const corner = (x: number, y: number): LngLat => {
    const c = map.unproject([x, y]);
    return [c.lng, c.lat];
  };
  const avoid = [
    ...el.querySelectorAll(".maplibregl-ctrl-top-right, .maplibregl-ctrl-bottom-right"),
  ].flatMap((ctrl): [LngLat, LngLat][] => {
    const r = ctrl.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return [];
    return [
      [
        corner(r.left - box.left - 4, r.top - box.top - 4),
        corner(r.right - box.left, r.bottom - box.top + 4),
      ],
    ];
  });
  return {
    rect: [corner(left + 4, 4), corner(el.clientWidth - 4, el.clientHeight - bottom - 4)],
    avoid,
  };
}

/**
 * Room around the framed area. `map` is what a panel covers (the sheet below, or the panel on
 * the left): it becomes the map's padding, so the centre and the limits of the map are those of
 * the part that shows. `fit` keeps the markers and their names clear of the edges (controls sit
 * right); day pins stand above their point, so the top gets more. Never more than the map can
 * give: on a short screen the room shrinks.
 */
function padding(
  el: HTMLElement,
  mode: MapMode,
  whole: boolean,
  inset: TripMapProps["inset"] = {},
) {
  const [width, height] = [el.clientWidth, el.clientHeight];
  const phone = width < 520;
  const base =
    mode === "day"
      ? // Photo pins stand above their point, and the credits sit at the bottom: leave room for both.
        phone
        ? { top: 112, bottom: 80, left: 56, right: 72 }
        : { top: 128, bottom: 96, left: 96, right: 112 }
      : whole
        ? phone
          ? { top: 40, bottom: 32, left: 32, right: 64 }
          : // Room on the right for the name of the easternmost place (labels sit beside dots).
            { top: 64, bottom: 64, left: 64, right: 176 }
        : phone
          ? { top: 56, bottom: 40, left: 56, right: 72 }
          : { top: 80, bottom: 80, left: 112, right: 128 };
  const map = {
    top: 0,
    right: 0,
    bottom: Math.max(0, Math.min(inset.bottom ?? 0, height - 200)),
    left: Math.max(0, Math.min(inset.left ?? 0, width - 200)),
  };
  const fit = (a: number, b: number, size: number) => {
    const k = Math.min(1, (size - 80) / Math.max(a + b, 1));
    return [Math.max(0, Math.floor(a * k)), Math.max(0, Math.floor(b * k))];
  };
  const room = { ...base };
  [room.top, room.bottom] = fit(base.top, base.bottom, height - map.bottom);
  [room.left, room.right] = fit(base.left, base.right, width - map.left);
  return { map, fit: room };
}

/** Lines in the trip's colour on a casing of the page's colour, and the blocks for the base names. */
function addLayers(map: MapLibre, { paper, accent }: { paper: string; accent: string }) {
  const empty = { type: "FeatureCollection" as const, features: [] };
  map.addSource("trip-lines", { type: "geojson", data: empty });
  map.addSource("trip-blocks", { type: "geojson", data: empty });
  const round = { "line-cap": "round", "line-join": "round" } as const;
  map.addLayer({
    id: "trip-lines-case",
    type: "line",
    source: "trip-lines",
    layout: round,
    paint: {
      "line-color": paper,
      "line-width": ["match", ["get", "line"], "air", 6, 8] as unknown as number,
      "line-opacity": 0.85,
    },
  });
  map.addLayer({
    id: "trip-lines-ground",
    type: "line",
    source: "trip-lines",
    filter: ["==", ["get", "line"], "ground"],
    layout: round,
    paint: { "line-color": accent, "line-width": 4 },
  });
  map.addLayer({
    id: "trip-lines-foot",
    type: "line",
    source: "trip-lines",
    filter: ["==", ["get", "line"], "foot"],
    layout: round,
    paint: { "line-color": accent, "line-width": 3.5, "line-dasharray": [0.1, 2] },
  });
  map.addLayer({
    id: "trip-lines-air",
    type: "line",
    source: "trip-lines",
    filter: ["==", ["get", "line"], "air"],
    paint: { "line-color": accent, "line-width": 3, "line-dasharray": [2.2, 1.6] },
  });
  // An invisible icon under every marker, so the base map's names keep off the markers. Upper
  // layers are placed first, so these claim their room before the base map's labels.
  const blank = 32;
  map.addImage("trip-blank", {
    width: blank,
    height: blank,
    data: new Uint8Array(blank * blank * 4),
  });
  map.addLayer({
    id: "trip-blocks",
    type: "symbol",
    source: "trip-blocks",
    layout: {
      "icon-image": "trip-blank",
      "icon-size": ["get", "size"] as unknown as number,
      "icon-anchor": ["get", "anchor"] as unknown as "center",
      "icon-allow-overlap": true,
    },
  });
}

/** Contents of a place's bubble: the place and every visit, each linking to its day. */
function bubble(trip: Trip, point: MapPoint) {
  const root = document.createElement("div");
  const title = document.createElement("p");
  title.className = "font-bold text-ink";
  title.textContent = point.name;
  root.append(title);
  const list = document.createElement("ul");
  list.className = "mt-1";
  for (const visit of point.visits) {
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = routeHref({ view: "plan", param: String(visit.day) });
    link.className = "flex min-h-tap items-center gap-2 border-t border-rule text-sm text-ink";
    const when = document.createElement("span");
    when.className = "num shrink-0 font-bold";
    when.textContent = dayLabel(visit.day, trip.days[visit.day - 1].date);
    const what = document.createElement("span");
    what.className = "min-w-0";
    what.textContent = `${visit.time ?? ""} ${visit.title}`.trim();
    link.append(when, what);
    item.append(link);
    list.append(item);
  }
  root.append(list);
  return root;
}

/** Contents of a route leg's bubble: where from and to, when, and a link to the day it leaves. */
function legBubble(trip: Trip, geometry: TripGeometry, leg: RouteLeg, areas: MapArea[]) {
  const name = (id: string) => pointName(geometry, id, areas);
  const root = document.createElement("div");
  const title = document.createElement("p");
  title.className = "leg-title font-bold text-ink";
  const arrow = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  arrow.setAttribute("viewBox", "0 0 24 24");
  arrow.setAttribute("aria-hidden", "true");
  arrow.innerHTML = '<path d="M5 12h14M12 5l7 7-7 7"/>';
  const from = document.createElement("span");
  from.textContent = name(leg.from);
  const to = document.createElement("span");
  to.textContent = name(leg.to);
  const sr = document.createElement("span");
  sr.className = "sr-only";
  sr.textContent = "から";
  title.append(from, sr, arrow, to);
  const facts = document.createElement("p");
  facts.className = "num text-sm text-ink-2";
  facts.textContent = legSummary(trip, leg);
  const link = document.createElement("a");
  link.href = routeHref({ view: "plan", param: String(leg.depart.day) });
  link.className =
    "mt-1 flex min-h-tap items-center border-t border-rule text-sm font-bold text-accent";
  link.textContent = `${dayLabel(leg.depart.day, trip.days[leg.depart.day - 1].date)}の旅程を開く`;
  root.append(title, facts, link);
  return root;
}
