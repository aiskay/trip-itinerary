import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from "maplibre-gl";

/**
 * The base map: OpenFreeMap vector tiles (OpenMapTiles schema, OpenStreetMap data) drawn in
 * the itinerary's own quiet palette, so the route in the trip's accent is the loudest thing.
 * OpenFreeMap needs no key or account. It is the only outside service the site uses.
 */
export const TILE_HOST = "https://tiles.openfreemap.org";

/** Colors of the base map. Kept muted: land and water close in value, labels in slate. */
const LIGHT = {
  land: "#eef1f4",
  water: "#c3d8e9",
  waterText: "#46698a",
  green: "#dfe9da",
  ice: "#ffffff",
  town: "#e5e9ef",
  building: "#dbe1e8",
  road: "#ffffff",
  roadCase: "#cfd6df",
  rail: "#a9b3c0",
  border: "#8d99aa",
  text: "#2e394d",
  textSoft: "#5f697b",
  halo: "#ffffff",
};

/** The same roles at night: land a step above the page (ground #101419), water below it. */
const DARK: typeof LIGHT = {
  land: "#18223a",
  water: "#0c1626",
  waterText: "#7f9cba",
  green: "#1a2a30",
  ice: "#222d42",
  town: "#1e2940",
  building: "#253149",
  road: "#2b3753",
  roadCase: "#131c2e",
  rail: "#48546a",
  border: "#6a778e",
  text: "#c9d0dc",
  textSoft: "#97a2b5",
  halo: "#111a2b",
};

type Palette = typeof LIGHT;

/** Japanese name where OpenStreetMap has one (リマ, クスコ), otherwise the local name. */
const NAME: ExpressionSpecification = ["coalesce", ["get", "name:ja"], ["get", "name"]];

const classIn = (...classes: string[]): ExpressionSpecification => [
  "in",
  ["get", "class"],
  ["literal", classes],
];

const MAJOR = classIn("motorway", "trunk", "primary", "secondary", "tertiary");

const layers = (C: Palette): LayerSpecification[] => [
  { id: "land", type: "background", paint: { "background-color": C.land } },
  {
    id: "ice",
    type: "fill",
    source: "omt",
    "source-layer": "landcover",
    filter: classIn("ice"),
    paint: { "fill-color": C.ice },
  },
  {
    id: "green",
    type: "fill",
    source: "omt",
    "source-layer": "landcover",
    filter: classIn("wood", "grass"),
    paint: { "fill-color": C.green, "fill-opacity": 0.6 },
  },
  {
    id: "town",
    type: "fill",
    source: "omt",
    "source-layer": "landuse",
    minzoom: 9,
    filter: classIn("residential", "suburb", "neighbourhood", "commercial", "retail"),
    paint: { "fill-color": C.town },
  },
  {
    id: "park",
    type: "fill",
    source: "omt",
    "source-layer": "park",
    paint: { "fill-color": C.green },
  },
  {
    id: "water",
    type: "fill",
    source: "omt",
    "source-layer": "water",
    filter: ["!=", ["get", "brunnel"], "tunnel"],
    paint: { "fill-color": C.water },
  },
  {
    id: "river",
    type: "line",
    source: "omt",
    "source-layer": "waterway",
    minzoom: 8,
    paint: {
      "line-color": C.water,
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.6, 14, 3],
    },
  },
  {
    id: "airport",
    type: "fill",
    source: "omt",
    "source-layer": "aeroway",
    minzoom: 11,
    filter: ["==", ["geometry-type"], "Polygon"],
    paint: { "fill-color": C.town },
  },
  {
    id: "building",
    type: "fill",
    source: "omt",
    "source-layer": "building",
    minzoom: 14,
    paint: { "fill-color": C.building },
  },
  {
    id: "road-case",
    type: "line",
    source: "omt",
    "source-layer": "transportation",
    minzoom: 6,
    filter: MAJOR,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": C.roadCase,
      "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 6, 1, 10, 2.5, 14, 9, 18, 30],
    },
  },
  {
    id: "road-minor",
    type: "line",
    source: "omt",
    "source-layer": "transportation",
    minzoom: 12,
    filter: classIn("minor", "service"),
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": C.road,
      "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 12, 0.8, 14, 3, 18, 18],
    },
  },
  {
    id: "road",
    type: "line",
    source: "omt",
    "source-layer": "transportation",
    minzoom: 6,
    filter: MAJOR,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": C.road,
      "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 6, 0.4, 10, 1.4, 14, 7, 18, 26],
    },
  },
  {
    id: "path",
    type: "line",
    source: "omt",
    "source-layer": "transportation",
    minzoom: 14,
    filter: classIn("path", "track"),
    paint: { "line-color": C.rail, "line-width": 1, "line-dasharray": [2, 2] },
  },
  {
    id: "rail",
    type: "line",
    source: "omt",
    "source-layer": "transportation",
    minzoom: 8,
    filter: classIn("rail", "transit"),
    paint: {
      "line-color": C.rail,
      "line-width": ["interpolate", ["linear"], ["zoom"], 8, 0.8, 14, 2],
      "line-dasharray": [3, 2],
    },
  },
  {
    id: "aerialway",
    type: "line",
    source: "omt",
    "source-layer": "transportation",
    minzoom: 11,
    filter: classIn("aerialway"),
    paint: { "line-color": C.textSoft, "line-width": 1.2, "line-dasharray": [1, 2] },
  },
  {
    id: "border",
    type: "line",
    source: "omt",
    "source-layer": "boundary",
    filter: ["all", ["==", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1]],
    paint: {
      "line-color": C.border,
      "line-width": ["interpolate", ["linear"], ["zoom"], 2, 0.6, 8, 1.4],
      "line-dasharray": [3, 2],
    },
  },
  {
    id: "water-name",
    type: "symbol",
    source: "omt",
    "source-layer": "water_name",
    filter: ["==", ["geometry-type"], "Point"],
    layout: {
      "text-field": NAME,
      "text-font": ["Noto Sans Italic"],
      "text-size": 12,
      "text-max-width": 8,
    },
    paint: { "text-color": C.waterText, "text-halo-color": C.halo, "text-halo-width": 1 },
  },
  {
    id: "road-name",
    type: "symbol",
    source: "omt",
    "source-layer": "transportation_name",
    minzoom: 15,
    layout: {
      "symbol-placement": "line",
      "text-field": ["get", "name"],
      "text-font": ["Noto Sans Regular"],
      "text-size": 11,
    },
    paint: { "text-color": C.textSoft, "text-halo-color": C.halo, "text-halo-width": 1.5 },
  },
  {
    id: "place-minor",
    type: "symbol",
    source: "omt",
    "source-layer": "place",
    minzoom: 12,
    filter: classIn("suburb", "neighbourhood", "quarter"),
    layout: {
      "text-field": NAME,
      "text-font": ["Noto Sans Regular"],
      "text-size": 12,
      "text-max-width": 8,
    },
    paint: { "text-color": C.textSoft, "text-halo-color": C.halo, "text-halo-width": 1.5 },
  },
  {
    id: "place-town",
    type: "symbol",
    source: "omt",
    "source-layer": "place",
    minzoom: 8,
    filter: classIn("town", "village"),
    layout: {
      "text-field": NAME,
      "text-font": ["Noto Sans Regular"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 8, 11, 14, 14],
      "text-max-width": 8,
    },
    paint: { "text-color": C.textSoft, "text-halo-color": C.halo, "text-halo-width": 1.5 },
  },
  {
    id: "place-city",
    type: "symbol",
    source: "omt",
    "source-layer": "place",
    minzoom: 3,
    filter: classIn("city"),
    layout: {
      "text-field": NAME,
      "text-font": ["Noto Sans Bold"],
      "text-size": ["interpolate", ["linear"], ["zoom"], 4, 12, 10, 16],
      "text-max-width": 8,
    },
    paint: { "text-color": C.text, "text-halo-color": C.halo, "text-halo-width": 1.5 },
  },
  {
    id: "place-country",
    type: "symbol",
    source: "omt",
    "source-layer": "place",
    maxzoom: 7,
    filter: classIn("country"),
    layout: {
      "text-field": NAME,
      "text-font": ["Noto Sans Bold"],
      "text-size": 13,
      "text-max-width": 6,
    },
    paint: { "text-color": C.textSoft, "text-halo-color": C.halo, "text-halo-width": 1.5 },
  },
];

/** The base map in light or dark colors (follows prefers-color-scheme, like the page). */
export function baseStyle(dark = false): StyleSpecification {
  return {
    version: 8,
    // A flat map: distances and directions read the same everywhere on screen.
    projection: { type: "mercator" },
    glyphs: `${TILE_HOST}/fonts/{fontstack}/{range}.pbf`,
    sources: { omt: { type: "vector", url: `${TILE_HOST}/planet` } },
    layers: layers(dark ? DARK : LIGHT),
  };
}
