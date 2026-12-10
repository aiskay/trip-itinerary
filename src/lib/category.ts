import type { Reservation, Stop, Trip } from "../types/trip";
import { flightOf, reservationOf } from "./stop";

/**
 * 予定の色。3 つだけ: 移動は旅の色、宿泊は珊瑚、観光と食事は琥珀。
 * CSS の `[data-cat]` が札・レール・地図のピンの色に変える（base.css）。
 */
export type Category = "move" | "stay" | "see";

/** What a stop is, for its icon: on the timeline, in the cover's Next and on the map's pins. */
export type StopKind =
  | "takeoff"
  | "landing"
  | "stay"
  | "train"
  | "meal"
  | "tour"
  | "sight"
  | "other";

export const CATEGORY_OF: Record<StopKind, Category> = {
  takeoff: "move",
  landing: "move",
  train: "move",
  other: "move",
  stay: "stay",
  meal: "see",
  tour: "see",
  sight: "see",
};

/** The stop kind of each kind of reservation (the timeline and 予約 show the same tile). */
export const RESERVATION_KIND: Record<Reservation["kind"], StopKind> = {
  sight: "sight",
  tour: "tour",
  train: "train",
  restaurant: "meal",
};

/* Title types of docs/content-and-data.md that say what a stop without a booking is. */
const STATION = /駅(を出発|に到着)$/;
const ON_THE_WAY = /(に集合|を出発|に到着|に乗車)$/;
const TOUR = /ツアーに参加$/;
const MEAL = /で(朝食|昼食|夕食)$/;

/**
 * What the stop is, read from what it points at: its flight, hotel or reservation, else its
 * title type (station, meeting point or arrival, tour, meal), else a place to see. The data
 * needs no extra field.
 */
export function stopKind(trip: Trip, stop: Stop): StopKind {
  const flight = flightOf(trip, stop);
  if (flight) return stop.time === flight.to.time ? "landing" : "takeoff";
  if (stop.stay) return "stay";
  const reservation = reservationOf(trip, stop);
  if (reservation) return RESERVATION_KIND[reservation.kind];
  if (STATION.test(stop.title)) return "train";
  if (ON_THE_WAY.test(stop.title)) return "other";
  if (TOUR.test(stop.title)) return "tour";
  if (MEAL.test(stop.title)) return "meal";
  if (stop.place) return "sight";
  return "other";
}
