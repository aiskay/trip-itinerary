import {
  Map as MapLibre,
  NavigationControl,
  setWorkerUrl,
  type LngLatBoundsLike,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import { useEffect, useRef, useState } from "react";
import { boundsOf } from "../../lib/geo";
import { useMedia } from "../../lib/media";
import type { LngLat } from "../../types/trip";
import "./map.css";
import { LOCALE, supportsWebGL } from "./shared";
import { baseStyle } from "./style";

setWorkerUrl(workerUrl);

/** A point on a guide's map: a numbered sight, or a named place on the way (入口, バス乗り場). */
export type GuidePoint = { coords: LngLat; number?: number; label: string };

export type GuideMapProps = {
  points: GuidePoint[];
  /** The way round, in order. Drawn as a dotted line under the points. */
  path: LngLat[];
  /** The positions the map opens on (the rest stay a zoom-out away). */
  focus: LngLat[];
  /** Accessible name of the map region. */
  label: string;
  className?: string;
};

/**
 * ガイドの簡単な地図: 回る道筋の線と、見どころの番号の点（見どころの一覧・回り方と同じ番号）。
 * 番号のない地点は小さな点に名前を添える。地図の画面と同じ背景（OpenFreeMap）を使う。
 */
export default function GuideMap(props: GuideMapProps) {
  const dark = useMedia("(prefers-color-scheme: dark)");
  return <ThemedGuideMap key={dark ? "dark" : "light"} dark={dark} {...props} />;
}

function ThemedGuideMap({
  dark,
  points,
  path,
  focus,
  label,
  className,
}: GuideMapProps & { dark: boolean }) {
  const container = useRef<HTMLDivElement>(null);
  const [offline, setOffline] = useState(false);
  const [webgl] = useState(supportsWebGL);

  useEffect(() => {
    if (!container.current || !webgl) return;
    const bounds = boundsOf(focus);
    const map = new MapLibre({
      container: container.current,
      style: baseStyle(dark),
      bounds: bounds as LngLatBoundsLike | undefined,
      fitBoundsOptions: { padding: { top: 40, bottom: 72, left: 88, right: 88 }, maxZoom: 17 },
      attributionControl: { compact: true },
      locale: LOCALE,
      maxZoom: 18,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      // A page-scrolling finger should scroll the page, not pan the map.
      cooperativeGestures: true,
      localIdeographFontFamily: "'IBM Plex Sans JP', 'Hiragino Sans', 'Noto Sans JP', sans-serif",
    });
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    map.addControl(new NavigationControl({ showCompass: false }), "top-right");
    map.on("error", (event) => {
      if (!navigator.onLine || /fetch|network/i.test(String(event.error?.message))) {
        setOffline(true);
      }
    });
    map.on("load", () => {
      const style = getComputedStyle(document.documentElement);
      const ink = style.getPropertyValue("--color-ink").trim() || "#24262b";
      const paper = style.getPropertyValue("--color-paper").trim() || "#ffffff";
      const accent = style.getPropertyValue("--trip-accent").trim() || ink;
      const onAccent = style.getPropertyValue("--trip-on-accent").trim() || paper;

      // Ids are prefixed: the base style already has layers named "path" and so on.
      map.addSource("guide-path", {
        type: "geojson",
        data: {
          type: "Feature",
          properties: {},
          geometry: { type: "LineString", coordinates: path },
        },
      });
      map.addSource("guide-points", {
        type: "geojson",
        data: {
          type: "FeatureCollection",
          features: points.map((p) => ({
            type: "Feature",
            properties: { number: p.number ?? 0, label: p.label, numbered: p.number !== undefined },
            geometry: { type: "Point", coordinates: p.coords },
          })),
        },
      });
      map.addLayer({
        id: "guide-path",
        type: "line",
        source: "guide-path",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": accent, "line-width": 3, "line-dasharray": [0.1, 2] },
      });
      const numbered = ["get", "numbered"] as never;
      map.addLayer({
        id: "guide-points",
        type: "circle",
        source: "guide-points",
        paint: {
          "circle-radius": ["case", numbered, 12, 6] as unknown as number,
          "circle-color": ["case", numbered, accent, paper] as unknown as string,
          "circle-stroke-color": ["case", numbered, paper, ink] as unknown as string,
          "circle-stroke-width": 2.5,
        },
      });
      map.addLayer({
        id: "guide-points-label",
        type: "symbol",
        source: "guide-points",
        layout: {
          "text-field": ["get", "label"],
          "text-font": ["Noto Sans Bold"],
          "text-size": 12,
          "text-max-width": 10,
          // Name to the right of the point, or above or below it; never to the left, where it could run
          // off the edge. A name with no room is left out: the number still shows.
          "text-variable-anchor": ["left", "top", "bottom"],
          "text-radial-offset": ["case", numbered, 1.5, 1] as unknown as number,
          "text-justify": "auto",
        },
        paint: { "text-color": ink, "text-halo-color": paper, "text-halo-width": 2 },
      });
      map.addLayer({
        id: "guide-points-number",
        type: "symbol",
        source: "guide-points",
        filter: numbered,
        layout: {
          "text-field": ["to-string", ["get", "number"]],
          "text-font": ["Noto Sans Bold"],
          "text-size": 13,
          // Numbers always show. Placement runs from the top layer down, so this layer sits on top
          // and the names (placed after) keep clear of the circles (padded to their size).
          "text-allow-overlap": true,
          "text-padding": 7,
        },
        paint: { "text-color": onAccent },
      });
    });
    return () => map.remove();
    // Points and path are fixed per guide; the parent re-mounts the map for another guide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!webgl) {
    return (
      <div
        className={`grid place-items-center bg-mist p-6 text-center text-ink-2 ${className ?? ""}`}
      >
        この端末は地図の表示に非対応。番号は見どころの一覧と回り方を参照。
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-mist ${className ?? ""}`}>
      <div ref={container} role="region" aria-label={label} className="size-full" />
      {offline && (
        <p className="absolute inset-x-3 bottom-3 z-[2] rounded-md bg-night px-4 py-3 text-sm text-on-night shadow-float">
          オフラインのため背景の地図は非表示。道筋と地点のみ表示。
        </p>
      )}
    </div>
  );
}
