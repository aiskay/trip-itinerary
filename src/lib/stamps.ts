import type { Country, Day } from "../types/trip";

/** Shared inks for countries the trip gives no colour, cycled in order of first appearance. */
const INKS = ["stamp-1", "stamp-2", "stamp-3", "stamp-4"] as const;

const cache = new WeakMap<Day[], { countries?: Record<string, Country>; colors: string[] }>();

/**
 * Ink of each day's stamp: the country's flag colour from the trip data, else a shared ink
 * per country, so the days of a country share it (in the stamp and on the day tabs).
 * Days without a country (on a plane) are grey. Dark mode lightens these with `.country-ink`.
 */
export function stampColors(days: Day[], countries?: Record<string, Country>): string[] {
  // The trip data never changes while the page is open: work it out once per trip.
  const known = cache.get(days);
  if (known && known.countries === countries) return known.colors;
  const order: string[] = [];
  const colors = days.map((day) => {
    if (!day.country) return "var(--color-stamp-none)";
    const own = countries?.[day.country]?.ink;
    if (own) return own;
    if (!order.includes(day.country)) order.push(day.country);
    return `var(--color-${INKS[order.indexOf(day.country) % INKS.length]})`;
  });
  cache.set(days, { countries, colors });
  return colors;
}

/** A slight, fixed tilt per day, so a run of stamps does not look machine-set. */
export function stampTilt(dayNumber: number) {
  return [-8, 5, -3, 7, -6, 3][dayNumber % 6];
}
