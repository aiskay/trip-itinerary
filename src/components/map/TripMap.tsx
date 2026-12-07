import {
  GeolocateControl,
  Map as MapLibre,
  NavigationControl,
  Popup,
  setWorkerUrl,
  type GeoJSONSource,
  type LngLatBoundsLike,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { useEffect, useRef, useState } from "react";
import {
  boundsOf,
  groupLegs,
  groupPoints,
  zoomToSeparate,
  type MapGroup,
  type MapPoint,
  type TripGeometry,
} from "../../lib/geo";
import { useMedia } from "../../lib/media";
import { formatDate } from "../../lib/time";
import type { LngLat, Trip } from "../../types/trip";
import "./map.css";
import { baseStyle } from "./style";

// The worker is bundled as a separate file next to the app (no CDN).
setWorkerUrl(workerUrl);

const LOCALE: Record<string, string> = {
  "Map.Title": "地図",
  "NavigationControl.ZoomIn": "拡大",
  "NavigationControl.ZoomOut": "縮小",
  "NavigationControl.ResetBearing": "北を上にする",
  "GeolocateControl.FindMyLocation": "現在地を表示",
  "GeolocateControl.LocationNotAvailable": "現在地を取得できない",
  "AttributionControl.ToggleAttribution": "地図の出典を表示",
  "AttributionControl.MapFeedback": "地図の誤りを報告",
  "Popup.Close": "閉じる",
  "CooperativeGesturesHandler.WindowsHelpText": "Ctrl キーを押しながらスクロールで拡大縮小",
  "CooperativeGesturesHandler.MacHelpText": "⌘ キーを押しながらスクロールで拡大縮小",
  "CooperativeGesturesHandler.MobileHelpText": "2 本の指で地図を動かす",
};

const GROUND = ["car", "taxi", "bus", "train", "cablecar", "boat"];
const KIND_RANK = { airport: 0, stay: 1, sight: 2, stop: 3 };

/** Zoom rounded to half steps: points are regrouped only when it changes. */
const step = (zoom: number) => Math.round(zoom * 2) / 2;

export type TripMapProps = {
  trip: Trip;
  geometry: TripGeometry;
  /** Bounds to frame. Undefined frames the whole route. */
  frame?: [LngLat, LngLat];
  /** Day to bring forward; the rest of the route is drawn faintly. */
  focusDay?: number;
  /** Id of the point whose bubble is open. */
  selected?: string;
  onSelect?: (id: string | undefined) => void;
  /** Accessible name of the map region. */
  label: string;
  className?: string;
};

/**
 * 地図。旅程から作った点と線（src/lib/geo.ts）を、OpenFreeMap の地図の上に旅の色で描く。
 * 背景の地図は通信が必要。通信がなくても、経路と地点は描いたまま案内を出す。
 */
/** Rebuilds the map when the device switches between light and dark, so both palettes apply. */
export default function TripMap(props: TripMapProps) {
  const dark = useMedia("(prefers-color-scheme: dark)");
  return <ThemedMap key={dark ? "dark" : "light"} dark={dark} {...props} />;
}

function ThemedMap({
  dark,
  trip,
  geometry,
  frame,
  focusDay,
  selected,
  onSelect,
  label,
  className,
}: TripMapProps & { dark: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibre | null>(null);
  const popupRef = useRef<Popup | null>(null);
  const onSelectRef = useRef(onSelect);
  const [ready, setReady] = useState(false);
  const [webgl] = useState(supportsWebGL);
  const [offline, setOffline] = useState(false);
  const [zoom, setZoom] = useState<number>();
  const groupsRef = useRef<MapGroup[]>([]);
  // The whole trip frames the flight arcs too: a long great circle bulges far past its ends.
  const whole = boundsOf([
    ...geometry.points.map((p) => p.coords),
    ...geometry.legs.flatMap((leg) => leg.path),
  ]);
  const target = frame ?? whole;

  useEffect(() => {
    onSelectRef.current = onSelect;
  });

  // Create the map once. Later prop changes move the camera or restyle the data instead.
  useEffect(() => {
    if (!container.current || !webgl) return;
    const map = new MapLibre({
      container: container.current,
      style: baseStyle(dark),
      bounds: target as LngLatBoundsLike | undefined,
      fitBoundsOptions: { padding: padding(container.current, !frame), maxZoom: 15 },
      attributionControl: { compact: true },
      locale: LOCALE,
      maxZoom: 18,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      localIdeographFontFamily: "'IBM Plex Sans JP', 'Hiragino Sans', 'Noto Sans JP', sans-serif",
    });
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.addControl(
      new GeolocateControl({
        positionOptions: { enableHighAccuracy: true },
        trackUserLocation: true,
      }),
      "top-right",
    );
    // Registering a handler also keeps MapLibre from logging every failed tile to the console.
    map.on("error", (event) => {
      if (!navigator.onLine || /fetch|network/i.test(String(event.error?.message))) {
        setOffline(true);
      }
    });
    map.on("load", () => {
      addRoute(map, themeColors());
      // One handler for every click: a dot opens its bubble, anywhere else closes it.
      // A grouped dot zooms in until its points come apart.
      map.on("click", (event) => {
        const [hit] = map.queryRenderedFeatures(event.point, { layers: ["points-hit"] });
        const id = hit?.properties?.id;
        const group = groupsRef.current.find((g) => g.id === id);
        if (group && group.members.length > 1 && container.current) {
          onSelectRef.current?.(undefined);
          map.fitBounds(boundsOf(group.members.map((m) => m.coords)) as LngLatBoundsLike, {
            padding: padding(container.current),
            maxZoom: 17,
            duration: prefersReducedMotion() ? 0 : 600,
          });
          return;
        }
        onSelectRef.current?.(typeof id === "string" ? id : undefined);
      });
      map.on("zoom", () => setZoom(step(map.getZoom())));
      setZoom(step(map.getZoom()));
      map.on("mouseenter", "points-hit", () => (map.getCanvas().style.cursor = "pointer"));
      map.on("mouseleave", "points-hit", () => (map.getCanvas().style.cursor = ""));
      setReady(true);
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
    };
    // The map is created once per mount; the effects below follow the props.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Route data at this zoom: near points grouped, legs merged, the focused day brought forward.
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || zoom === undefined) return;
    const groups = groupPoints(geometry.points, zoom, trip.mapAreas);
    groupsRef.current = groups;
    const onDay = (point: MapPoint) => !focusDay || point.visits.some((v) => v.day === focusDay);
    void (map.getSource("legs") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: groupLegs(geometry.legs, groups).map((leg) => ({
        type: "Feature",
        properties: { mode: leg.mode, focus: !focusDay || leg.days.includes(focusDay) },
        geometry: { type: "LineString", coordinates: leg.path },
      })),
    });
    void (map.getSource("points") as GeoJSONSource).setData({
      type: "FeatureCollection",
      features: groups.map((group) => ({
        type: "Feature",
        properties: {
          id: group.id,
          kind: group.kind,
          label: group.label,
          count: group.members.length,
          rank: KIND_RANK[group.kind],
          focus: group.members.some(onDay),
        },
        geometry: { type: "Point", coordinates: group.coords },
      })),
    });
  }, [ready, geometry, focusDay, zoom, trip.mapAreas]);

  // Camera: frame the requested area.
  const targetKey = JSON.stringify(target);
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || !target || !container.current) return;
    map.fitBounds(target as LngLatBoundsLike, {
      padding: padding(container.current, !frame),
      maxZoom: 15,
      duration: prefersReducedMotion() ? 0 : 900,
    });
    // targetKey stands in for target, whose identity changes on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, targetKey]);

  // Bubble for the selected point.
  useEffect(() => {
    const map = mapRef.current;
    const previous = popupRef.current;
    popupRef.current = null;
    previous?.remove();
    if (!ready || !map || !selected) return;
    const point = geometry.points.find((p) => p.id === selected);
    if (!point) return;
    popupRef.current = new Popup({
      closeButton: false,
      closeOnClick: false,
      maxWidth: "280px",
      offset: 14,
      className: "trip-popup",
    })
      .setLngLat(point.coords)
      .setDOMContent(bubble(trip, point))
      .addTo(map);
    // Chosen from the list while hidden in a group: zoom in until it stands alone.
    const current = map.getZoom();
    const alone = zoomToSeparate(geometry.points, point.id, step(current));
    if (alone > current || !map.getBounds().contains(point.coords)) {
      map.easeTo({
        center: point.coords,
        zoom: Math.max(current, alone),
        duration: prefersReducedMotion() ? 0 : 600,
      });
    }
  }, [ready, selected, geometry, trip]);

  if (!webgl) {
    return (
      <div
        className={`grid place-items-center bg-mist p-6 text-center text-ink-2 ${className ?? ""}`}
      >
        この端末は地図の表示に非対応。旅程の各予定からマップアプリを開ける。
      </div>
    );
  }

  return (
    <div className={`relative bg-mist ${className ?? ""}`}>
      {/* size-full, not absolute: maplibre-gl.css (unlayered) sets position: relative on it. */}
      <div ref={container} role="region" aria-label={label} className="size-full" />
      {offline && (
        <p className="absolute inset-x-3 bottom-3 z-[2] rounded-md bg-night px-4 py-3 text-sm text-on-night shadow-float md:right-auto md:max-w-[360px]">
          オフラインのため背景の地図は非表示。ルートと地点のみ表示。
        </p>
      )}
    </div>
  );
}

/** MapLibre needs WebGL 2. Without it the page shows a note instead of a blank box. */
function supportsWebGL() {
  try {
    return document.createElement("canvas").getContext("webgl2") !== null;
  } catch {
    return false;
  }
}

/**
 * Room around the framed area, so edge points keep their names on screen (controls sit right).
 * The whole route is framed tighter: its edge points are airports with short city names, and a
 * route spanning the Pacific should fill the frame rather than float in a band of ocean.
 */
function padding(el: HTMLElement, whole = false) {
  const phone = el.clientWidth < 520;
  if (whole) {
    return phone
      ? { top: 32, bottom: 48, left: 28, right: 56 }
      : { top: 48, bottom: 72, left: 56, right: 80 };
  }
  return phone
    ? { top: 40, bottom: 48, left: 64, right: 80 }
    : { top: 80, bottom: 80, left: 112, right: 128 };
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The page's own colors, so the dots match the legend in light and dark. */
function themeColors() {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  const ink = read("--color-ink", "#172238");
  return {
    ink,
    paper: read("--color-paper", "#ffffff"),
    accent: read("--trip-accent", ink),
  };
}

/** Route lines and stops, drawn above the base map. Same rules as the timeline: air is dashed. */
function addRoute(
  map: MapLibre,
  { ink, paper, accent }: { ink: string; paper: string; accent: string },
) {
  const empty = { type: "FeatureCollection" as const, features: [] };
  map.addSource("legs", { type: "geojson", data: empty });
  map.addSource("points", { type: "geojson", data: empty });

  const fade = (on: number, off: number) =>
    ["case", ["get", "focus"], on, off] as unknown as number;

  map.addLayer({
    id: "legs-case",
    type: "line",
    source: "legs",
    filter: ["in", ["get", "mode"], ["literal", GROUND]],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": paper, "line-width": 7, "line-opacity": fade(1, 0.4) },
  });
  map.addLayer({
    id: "legs-ground",
    type: "line",
    source: "legs",
    filter: ["in", ["get", "mode"], ["literal", GROUND]],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": accent, "line-width": 3.5, "line-opacity": fade(1, 0.3) },
  });
  map.addLayer({
    id: "legs-foot",
    type: "line",
    source: "legs",
    filter: ["in", ["get", "mode"], ["literal", ["walk", "unknown"]]],
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": accent,
      "line-width": 3,
      "line-dasharray": [0.1, 2],
      "line-opacity": fade(1, 0.3),
    },
  });
  map.addLayer({
    id: "legs-air",
    type: "line",
    source: "legs",
    filter: ["==", ["get", "mode"], "flight"],
    paint: {
      "line-color": accent,
      "line-width": 2,
      "line-dasharray": [3, 2],
      "line-opacity": fade(0.9, 0.3),
    },
  });
  const grouped = [">", ["get", "count"], 1];
  map.addLayer({
    id: "points",
    type: "circle",
    source: "points",
    layout: { "circle-sort-key": ["-", 10, ["get", "rank"]] },
    paint: {
      "circle-radius": [
        "case",
        grouped,
        11,
        ["match", ["get", "kind"], ["stay", "airport"], 7, 6],
      ] as unknown as number,
      "circle-color": [
        "case",
        grouped,
        ink,
        ["match", ["get", "kind"], ["stay", "airport"], ink, paper],
      ] as unknown as string,
      "circle-stroke-color": [
        "case",
        grouped,
        paper,
        ["match", ["get", "kind"], ["stay", "airport"], paper, accent],
      ] as unknown as string,
      "circle-stroke-width": 3,
      "circle-opacity": fade(1, 0.45),
      "circle-stroke-opacity": fade(1, 0.45),
    },
  });
  // How many points a grouped dot holds.
  map.addLayer({
    id: "points-count",
    type: "symbol",
    source: "points",
    filter: grouped as never,
    layout: {
      "text-field": ["to-string", ["get", "count"]],
      "text-font": ["Noto Sans Bold"],
      "text-size": 12,
      "text-allow-overlap": true,
      "text-ignore-placement": true,
    },
    paint: { "text-color": paper, "text-opacity": fade(1, 0.6) },
  });
  // One name per dot: a group is named by its strongest point (an airport's city first).
  map.addLayer({
    id: "points-label",
    type: "symbol",
    source: "points",
    layout: {
      "text-field": ["get", "label"],
      "text-font": ["Noto Sans Bold"],
      "text-size": 12,
      "text-max-width": 14,
      // Below the dot first: a centred name stays inside the padded frame at the edges.
      "text-variable-anchor": ["top", "bottom", "left", "right"],
      "text-radial-offset": ["case", grouped, 1.8, 1.4] as unknown as number,
      "text-justify": "auto",
      "symbol-sort-key": ["get", "rank"],
    },
    paint: {
      "text-color": ink,
      "text-halo-color": paper,
      "text-halo-width": 2,
      "text-opacity": fade(1, 0),
    },
  });
  // An invisible icon on every dot, so that names (the trip's and the base map's) keep off
  // the dots. Upper layers are placed first, so this layer sits above the labels.
  const blank = 28;
  map.addImage("blank", { width: blank, height: blank, data: new Uint8Array(blank * blank * 4) });
  map.addLayer({
    id: "points-block",
    type: "symbol",
    source: "points",
    layout: {
      "icon-image": "blank",
      "icon-size": ["case", grouped, 1, 0.65] as unknown as number,
      "icon-allow-overlap": true,
    },
  });
  // A wide, invisible circle so that a finger can hit a 12px dot.
  map.addLayer({
    id: "points-hit",
    type: "circle",
    source: "points",
    paint: { "circle-radius": 22, "circle-opacity": 0 },
  });
}

/** Contents of the bubble: the place and every visit, each linking to its day. */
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
    link.href = `#plan/${visit.day}`;
    link.className = "flex min-h-tap items-center gap-2 border-t border-rule text-sm text-ink";
    const when = document.createElement("span");
    when.className = "num shrink-0 font-bold text-accent";
    when.textContent = `${visit.day}日目 ${formatDate(trip.days[visit.day - 1].date)}`;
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
