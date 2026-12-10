import type { Place, Rate } from "../types/trip";
import { formatWithYen } from "./money";

const NUMBER = new Intl.NumberFormat("ja-JP");

/** "4,000m" */
export const formatAltitude = (meters: number) => `${NUMBER.format(meters)}m`;

/** What to know before going, shown beside a place in 旅程 and ガイド: hours, fee, altitude. */
export function placeFacts(place: Place, rates: Rate[]): [string, string][] {
  const facts: [string, string][] = [];
  if (place.hours) facts.push(["営業時間", place.hours]);
  const fee = typeof place.fee === "object" ? formatWithYen(place.fee, rates) : place.fee;
  if (fee) facts.push(["料金", fee]);
  if (place.altitude !== undefined) facts.push(["標高", formatAltitude(place.altitude)]);
  return facts;
}
