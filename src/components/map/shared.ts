/** Settings shared by the trip map and the guide maps. Imported only by them, so it loads lazily too. */
import { Map as MapLibre, NavigationControl, prewarm, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "./map.css";
import { baseStyle } from "./style";

// The worker is bundled as a separate file next to the app (no CDN). Started once and kept, so
// a map opened again (another view, another guide, a dark-mode switch) does not reload it.
setWorkerUrl(workerUrl);
prewarm();

/** MapLibre's own words (buttons, gesture hints) in Japanese. */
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

/** MapLibre needs WebGL 2. Without it the page shows a note instead of a blank box. */
export function supportsWebGL() {
  try {
    return document.createElement("canvas").getContext("webgl2") !== null;
  } catch {
    return false;
  }
}

type Options = Omit<ConstructorParameters<typeof MapLibre>[0], "style"> & { dark: boolean };

/**
 * A map on the OpenFreeMap base in the page's palette: Japanese labels and controls, north up
 * (no rotation or tilt), zoom buttons top right. `onOffline` is called when the base map's
 * tiles cannot be fetched.
 */
export function createBaseMap({ dark, ...options }: Options, onOffline: () => void) {
  const map = new MapLibre({
    style: baseStyle(dark),
    attributionControl: { compact: true },
    locale: LOCALE,
    maxZoom: 18,
    dragRotate: false,
    pitchWithRotate: false,
    touchPitch: false,
    localIdeographFontFamily: "'IBM Plex Sans JP', 'Hiragino Sans', 'Noto Sans JP', sans-serif",
    ...options,
  });
  map.touchZoomRotate.disableRotation();
  map.keyboard.disableRotation();
  map.addControl(new NavigationControl({ showCompass: false }), "top-right");
  // Registering a handler also keeps MapLibre from logging every failed tile to the console.
  map.on("error", (event) => {
    if (!navigator.onLine || /fetch|network/i.test(String(event.error?.message))) onOffline();
  });
  return map;
}

/** The page's own colors, so the map's dots and lines match the page in light and dark. */
export function themeColors() {
  const style = getComputedStyle(document.documentElement);
  const read = (name: string, fallback: string) => style.getPropertyValue(name).trim() || fallback;
  const ink = read("--color-ink", "#24262b");
  const paper = read("--color-paper", "#ffffff");
  return {
    ink,
    paper,
    accent: read("--trip-accent", ink),
    /** Number discs (the order of stops and moves): grey, apart from the accent lines and the category pins. */
    num: read("--color-num", "#5f6875"),
    onNum: read("--color-on-num", "#ffffff"),
  };
}
