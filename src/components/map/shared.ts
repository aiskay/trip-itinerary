/** Settings shared by the trip map and the guide maps. */

/** MapLibre's own words (buttons, gesture hints) in Japanese. */
export const LOCALE: Record<string, string> = {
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
