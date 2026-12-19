/**
 * The data model of one trip (trips/<repo>/<slug>/trip.ts). UI components only read this shape.
 * Field rules (privacy, unconfirmed info, time zones) are in docs/content-and-data.md.
 */

/** Output of an image imported with `?photo` (vite-imagetools, `as=picture`). */
export type Picture = {
  sources: Record<string, string>;
  img: { src: string; w: number; h: number };
};

export type Photo = {
  image: Picture;
  /** What the photo shows, for screen readers. */
  alt: string;
  /** Id of an entry in `Trip.credits`. */
  credit: string;
};

export type Credit = {
  id: string;
  /** Work title as given at the source. */
  title: string;
  author: string;
  license: string;
  licenseUrl?: string;
  /** Page of the original file. */
  source: string;
  /** Changes made to the original (required for CC BY). */
  changes?: string;
};

/** ISO 4217 code. Display names live in src/lib/money.ts. */
export type Currency = string;

export type Money = { amount: number; currency: Currency };

/** Set on anything not yet checked against a reliable source. Shows a "要確認" tag. */
type Checkable = { unconfirmed?: boolean };

/** [longitude, latitude] in WGS 84, as on OpenStreetMap. Five decimals (about 1 m) is plenty. */
export type LngLat = [number, number];

export type Place = Checkable & {
  name: string;
  /** Text passed to the map search. Prefer the official name plus the city. */
  mapQuery?: string;
  photo?: Photo;
  /** Opening hours as plain text, e.g. "6:00〜17:30". */
  hours?: string;
  /** Admission. A string for things like "無料" or "ツアー代に含む". */
  fee?: Money | string;
  /** Planned time on site, in minutes. */
  stay?: number;
  /** Meters above sea level. */
  altitude?: number;
  description?: string;
  /** What to see or do there, one short sentence each. Shown as a list under the description. */
  highlights?: string[];
  /** Official website (https). Only a site run by the place itself or its operator. */
  website?: string;
  /** Position on the map page. Without it the place is listed but not drawn. */
  coords?: LngLat;
};

/**
 * A note in the data: one short paragraph, or points with one fact each. Use points when a note
 * holds several facts (a fallback, a fare, a warning), so they can be scanned on a phone.
 */
export type NoteText = string | string[];

/** HH:MM, 24-hour, in the stop's own time zone. */
export type ClockTime = `${number}:${number}`;

export type Stop = Checkable & {
  kind: "stop";
  time?: ClockTime;
  /** Only when it differs from the day's time zone (e.g. a transit airport). */
  timeZone?: string;
  title: string;
  place?: Place;
  note?: NoteText;
  /** Id of a `Flight` this stop belongs to. Links to the bookings view. */
  flight?: string;
  /** Id of a `Stay`. Links to the bookings view. */
  stay?: string;
  /** Id of a `Reservation` (an entry ticket, a tour, a train, a table). Links to the bookings view. */
  reservation?: string;
  /** Id of a `Guide` about the place visited here. Shows a "ガイド" link on the stop. */
  guide?: string;
  /**
   * Map position for a stop with no place of its own (a station, a meeting point).
   * Stops linked to a place, stay or flight take the position from there.
   */
  at?: LngLat;
};

export type TransportMode =
  | "walk"
  | "taxi"
  | "car"
  | "bus"
  | "train"
  | "flight"
  | "cablecar"
  | "boat";

export type Move = Checkable & {
  kind: "move";
  mode: TransportMode;
  /** Minutes. */
  duration?: number;
  /** What to look for, e.g. "ペルー鉄道 オリャンタイタンボ駅から". */
  label?: string;
  note?: NoteText;
};

export type Entry = Stop | Move;

/**
 * A flag drawn from colour bands, not an image or emoji (Windows shows no flag emoji).
 * vertical / horizontal: equal bands. disc: a disc of colors[1] on colors[0].
 * canton: 13 stripes alternating colors[0] and colors[1], with a plain colors[2] canton.
 */
export type Flag = {
  layout: "vertical" | "horizontal" | "disc" | "canton";
  colors: string[];
};

export type Country = {
  /** @deprecated No longer shown (the day stamps and coloured dots are gone). Kept so older trip data still type-checks. */
  ink?: string;
  /** Drawn beside the day's place name. */
  flag?: Flag;
  /**
   * A small picture shown beside the place name instead of the flag, e.g. a prefecture's mascot
   * on a domestic trip. Import the file in trip.ts (`import emblem from "./images/emblem.svg"`).
   * Square artwork, drawn at 28px.
   */
  emblem?: string;
};

export type Day = {
  /** YYYY-MM-DD in the day's local time zone. */
  date: string;
  /** IANA name, e.g. "America/Lima". Times in this day are local to it. */
  timeZone: string;
  /** Where the night is spent or the main area, e.g. "クスコ". */
  area: string;
  /**
   * Country of the day, e.g. "ペルー". Named under the day heading, with its flag (or emblem)
   * from `Trip.countries` beside the place name. Leave it out for nights on a plane.
   */
  country?: string;
  altitude?: number;
  summary?: string;
  /** Id of a `MapArea` that frames this day. Without it the smallest area holding the day is used. */
  mapArea?: string;
  entries: Entry[];
};

export type FlightEnd = {
  airport: string;
  /** IATA code. */
  code: string;
  terminal?: string;
  date: string;
  time: ClockTime;
  timeZone: string;
};

export type Flight = Checkable & {
  id: string;
  airline: string;
  number: string;
  from: FlightEnd;
  to: FlightEnd;
  note?: NoteText;
};

export type Stay = Checkable & {
  id: string;
  name: string;
  area: string;
  mapQuery: string;
  checkIn: { date: string; time?: ClockTime };
  checkOut: { date: string; time?: ClockTime };
  note?: NoteText;
  /** Approximate is fine for a sample; for a real trip use the booking's address. */
  coords?: LngLat;
};

/**
 * Something booked ahead besides flights and hotels: an entry ticket with a time slot, a tour,
 * a train seat, a restaurant table. Like the others, no booking numbers or names.
 */
export type Reservation = Checkable & {
  id: string;
  kind: "sight" | "tour" | "train" | "restaurant";
  /** What is booked, e.g. "マチュピチュ遺跡の入場券". */
  name: string;
  area: string;
  /** Local date and time of the visit (the booked entry time, the train's departure). */
  date: string;
  time?: ClockTime;
  /** How and how early to book, e.g. "入場時刻ごとの定員制。日付と時刻を指定して購入する。". */
  howToBook?: string;
  /** The official site where it is booked. */
  website?: string;
  note?: NoteText;
};

export type BudgetItem = Checkable & {
  label: string;
  cost: Money;
  note?: string;
};

/** Yen per one unit of the currency. */
export type Rate = { currency: Currency; yen: number };

/** One tab on the map page, e.g. a city. `bounds` is [[west, south], [east, north]]. */
export type MapArea = {
  id: string;
  name: string;
  bounds: [LngLat, LngLat];
};

/** A source a guide's facts were checked against. */
export type Source = { title: string; url: string };

export type GuideSight = {
  /** Referenced by `GuideStep.sight`. */
  id: string;
  name: string;
  body: string;
  photo?: Photo;
  /** Position on the guide's map. */
  at?: LngLat;
};

export type GuideStep = {
  text: string;
  /** Id of the sight this step reaches: the step shows the sight's number. */
  sight?: string;
  /** Position of a step that is not a sight (a bus stop, the entrance). Drawn as a small dot. */
  at?: LngLat;
  /** Name of that position on the map, e.g. "入口". */
  label?: string;
};

/**
 * A longer read about one place or facility: its background and history, what to see and how
 * to go round it. Opened from the stops that link to it (`Stop.guide`) and from the guide list.
 * Hours, fees and altitude are not repeated here: they come from the linked stop's `place`.
 */
export type Guide = Checkable & {
  /** Used in the URL: #guide/<id>. */
  id: string;
  name: string;
  /** Id of a `MapArea`. Guides are listed under their area, in travel order. */
  area: string;
  /** One sentence for the list: what the place is. */
  summary: string;
  photo?: Photo;
  /** Background and history, one paragraph per entry. */
  history: string[];
  /**
   * What to see, in the order the route passes them. Each is numbered; the same number marks
   * it on the guide's map and on the route steps that reach it.
   */
  sights: GuideSight[];
  /**
   * How to go round it: one or more routes, each a sequence of steps. The first route whose
   * steps have positions is drawn on the guide's map.
   */
  routes: {
    name: string;
    steps: GuideStep[];
    /**
     * The way along the actual paths and roads, for the map. Without it the map joins the
     * step positions with straight lines.
     */
    path?: LngLat[];
    note?: string;
  }[];
  /** Things to watch out for (altitude, rules, what to bring). */
  cautions?: string[];
  /** Where the facts were checked. At least one; shown at the end of the guide. */
  sources: Source[];
};

/** Small pictures for the info notes and their rows. */
export type NoteIcon =
  | "info"
  | "bus"
  | "train"
  | "weather"
  | "rain"
  | "snow"
  | "cloud"
  | "sun"
  | "status";

/** One stop of a way to get somewhere: a time and a place, then how to ride on to the next stop. */
export type RouteStep = {
  /** HH:MM, or a rough time such as "18:30ごろ". */
  time: string;
  place: string;
  /** How to go on to the next step, e.g. "10:15発 空港線 快速". Leave it out on the last step. */
  ride?: string;
};

/** One way to get somewhere, drawn as times on a line. Several of them make a comparison. */
export type NoteRoute = {
  /** The status in words, never color alone: "第一候補", "雨のとき", "おすすめしない". */
  label: string;
  /** "main" stresses it in the trip color, "risky" in the caution color. Plain when left out. */
  tone?: "main" | "risky";
  /** What it is, e.g. "高速バス", "在来線と特急". */
  title: string;
  steps: RouteStep[];
  note?: string;
};

/**
 * A block on the info view. Put facts that line up in `rows`, `routes` or `items`, and keep `body`
 * to one or two short sentences, so nothing turns into a long paragraph.
 */
export type Note = {
  title: string;
  icon?: NoteIcon;
  body?: string;
  /** Label and value pairs, e.g. a day and its weather, a bus and its times. */
  rows?: { term: string; value: string; sub?: string; icon?: NoteIcon }[];
  /** Ways to get somewhere, compared. Ordered by departure. */
  routes?: NoteRoute[];
  /** Short points, one fact each. */
  items?: string[];
  href?: string;
  linkLabel?: string;
  /** More links, shown after `href`. */
  links?: { href: string; label: string }[];
};

export type Trip = {
  title: string;
  /**
   * The cover's subtitle, one line under the title (and beside it in the PC bar): where the trip
   * goes ("ペルー、ボリビア"), or a short line about it ("天空の鏡から、天使の街へ").
   */
  region: string;
  /** Marks every screen as a sample with fictional data. */
  sample?: boolean;
  homeTimeZone: string;
  /** Countries named in `days[].country`: a simplified flag (or an emblem) for the day heading. */
  countries?: Record<string, Country>;
  cover: Photo;
  days: Day[];
  flights: Flight[];
  stays: Stay[];
  /** Entry tickets, tours, trains and tables booked ahead. Listed after the hotels. */
  reservations?: Reservation[];
  /** Longer reads about the places visited (#guide). Linked from stops by `Stop.guide`. */
  guides?: Guide[];
  /** Airport positions by IATA code, so flight stops can be drawn on the map. */
  airports?: Record<string, LngLat>;
  /** A note that applies to every flight (e.g. where the times come from). Shown once above the tickets. */
  flightsNote?: string;
  /** Official airport websites by IATA code. Linked from the flight tickets in 予約. */
  airportWebsites?: Record<string, string>;
  /** Areas the map page can zoom to. The whole route is always the first tab. */
  mapAreas?: MapArea[];
  budget?: { asOf: string; rates: Rate[]; items: BudgetItem[] };
  packing?: string[];
  notes?: Note[];
  credits: Credit[];
};
