import type { Flight, FlightEnd, Reservation, Stay, Stop, Trip } from "../types/trip";

/*
 * What a stop on the itinerary refers to. The timeline (DayPlan) and the map (geo.ts) both read
 * these, so a pin and the stop's map button always point at the same airport or hotel.
 */

export const stayOf = (trip: Trip, stop: Stop): Stay | undefined =>
  stop.stay ? trip.stays.find((s) => s.id === stop.stay) : undefined;

export const flightOf = (trip: Trip, stop: Stop): Flight | undefined =>
  stop.flight ? trip.flights.find((f) => f.id === stop.flight) : undefined;

export const reservationOf = (trip: Trip, stop: Stop): Reservation | undefined =>
  stop.reservation ? trip.reservations?.find((r) => r.id === stop.reservation) : undefined;

/** The end of the flight the stop is at: its arrival when the times match, else its departure. */
export function flightEndOf(trip: Trip, stop: Stop): FlightEnd | undefined {
  const flight = flightOf(trip, stop);
  if (!flight) return undefined;
  return stop.time === flight.to.time ? flight.to : flight.from;
}

/** Id of the flight, stay or reservation the stop belongs to (its entry in 予約). */
export const bookingOf = (stop: Stop) => stop.flight ?? stop.stay ?? stop.reservation;
