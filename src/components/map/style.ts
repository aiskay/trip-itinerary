import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from "maplibre-gl";

/**
 * The base map: OpenFreeMap vector tiles (OpenMapTiles schema, OpenStreetMap data) drawn in
 * the itinerary's own coloured palette (sea, woods, dry land and towns told apart).
 * OpenFreeMap needs no key or account. It is the only outside service the site uses.
 */
export const TILE_HOST = "https://tiles.openfreemap.org";

/**
 * Colors of the base map: clear blue water, green woods and grass, sandy dry land, warm grey
 * towns, labels in dark ink. Coloured so the reader can tell sea, mountains and cities apart;
 * the route on top is in the trip's accent and the numbers in grey (see TripMap).
 */
const LIGHT = {
  land: "#f4f2ec",
  water: "#8fcbef",
  waterText: "#1f5f8c",
  green: "#c6e3b0",
  grass: "#dcedc8",
  farm: "#ebefd3",
  sand: "#f1e2bb",
  rock: "#e3ddd2",
  wetland: "#cfe8dc",
  ice: "#ffffff",
  town: "#ece5d9",
  building: "#e1d6c6",
  road: "#ffffff",
  roadCase: "#d8cdbd",
  highway: "#ffd98c",
  highwayCase: "#e5b862",
  rail: "#8f98a3",
  border: "#9a86ad",
  text: "#222b36",
  textSoft: "#4f5a67",
  halo: "#ffffff",
};

/**
 * The same roles at night, still in colour: deep blue water, dark green woods, dusky sand.
 * Land sits a step above the page (ground #111214) so the map reads as a surface.
 */
const DARK: typeof LIGHT = {
  land: "#202227",
  water: "#173a57",
  waterText: "#8cc3ea",
  green: "#1f3826",
  grass: "#253526",
  farm: "#2a2e25",
  sand: "#3d3626",
  rock: "#2e2c29",
  wetland: "#1e3531",
  ice: "#2c323b",
  town: "#2b2a2b",
  building: "#36332f",
  road: "#3b3e45",
  roadCase: "#17181c",
  highway: "#7a6438",
  highwayCase: "#2c2416",
  rail: "#6d7582",
  border: "#9d8cb3",
  text: "#eceef1",
  textSoft: "#b0b7c1",
  halo: "#15171b",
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
const HIGHWAY = classIn("motorway", "trunk");

/** A landcover class filled in one colour. */
const cover = (id: string, cls: string, color: string): LayerSpecification => ({
  id,
  type: "fill",
  source: "omt",
  "source-layer": "landcover",
  filter: classIn(cls),
  paint: { "fill-color": color },
});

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
  cover("farm", "farmland", C.farm),
  cover("grass", "grass", C.grass),
  cover("green", "wood", C.green),
  cover("sand", "sand", C.sand),
  cover("rock", "rock", C.rock),
  cover("wetland", "wetland", C.wetland),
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
    id: "highway-case",
    type: "line",
    source: "omt",
    "source-layer": "transportation",
    minzoom: 5,
    filter: HIGHWAY,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": C.highwayCase,
      "line-width": [
        "interpolate",
        ["exponential", 1.5],
        ["zoom"],
        5,
        1.2,
        10,
        3.2,
        14,
        10,
        18,
        32,
      ],
    },
  },
  {
    id: "highway",
    type: "line",
    source: "omt",
    "source-layer": "transportation",
    minzoom: 5,
    filter: HIGHWAY,
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": C.highway,
      "line-width": ["interpolate", ["exponential", 1.5], ["zoom"], 5, 0.6, 10, 2, 14, 8, 18, 28],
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
      "text-size": 12,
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
      "text-size": ["interpolate", ["linear"], ["zoom"], 8, 12, 14, 14],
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
