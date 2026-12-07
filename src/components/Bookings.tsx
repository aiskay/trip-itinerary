import { BedDouble, Globe, Plane } from "lucide-react";
import { useEffect } from "react";
import { daysBetween, elapsedMinutes, formatDate, formatDuration } from "../lib/time";
import type { Flight, FlightEnd, Stay, Trip } from "../types/trip";
import { BLOCK_TITLE, VIEW_SECTION, VIEW_TITLE } from "./classes";
import { MapLink, Unconfirmed } from "./Marks";

/** 予約: フライトとホテル。予約番号や氏名は載せない（docs/content-and-data.md）。 */
export function Bookings({ trip, focus }: { trip: Trip; focus?: string }) {
  // Arriving from "予約詳細" in the timeline: bring that booking into view.
  useEffect(() => {
    if (!focus) return;
    const target = document.getElementById(`booking-${focus}`);
    target?.scrollIntoView({ block: "start" });
    target?.focus({ preventScroll: true });
  }, [focus]);

  return (
    <section aria-labelledby="bookings-heading" className={VIEW_SECTION}>
      <h2 id="bookings-heading" className={VIEW_TITLE}>
        予約
      </h2>
      <p className="mt-1 text-sm text-ink-2">時刻はすべて現地時間。</p>

      <h3 className={`${BLOCK_TITLE} mt-8 flex items-center gap-2`}>
        <Plane size={18} aria-hidden className="text-accent" />
        フライト
      </h3>
      {trip.flightsNote && <p className="mt-1 text-sm text-ink-2">{trip.flightsNote}</p>}
      <ol className="mt-3 grid gap-3 lg:grid-cols-2">
        {trip.flights.map((flight) => (
          <FlightTicket key={flight.id} flight={flight} sites={trip.airportWebsites ?? {}} />
        ))}
      </ol>

      <h3 className={`${BLOCK_TITLE} mt-12 flex items-center gap-2`}>
        <BedDouble size={18} aria-hidden className="text-accent" />
        ホテル
      </h3>
      <ol className="mt-2">
        {trip.stays.map((stay) => (
          <StayRow key={stay.id} stay={stay} />
        ))}
      </ol>
    </section>
  );
}

/**
 * 予約票。搭乗券に似せた形が意味を持つ唯一の場所なので、ここだけ地の色で囲う。
 * 一覧で何枚も見比べるので、空港コードと時刻を 1 行にまとめて低く保つ。
 */
function FlightTicket({ flight, sites }: { flight: Flight; sites: Record<string, string> }) {
  const minutes = elapsedMinutes(flight.from, flight.to);
  const dayShift = daysBetween(flight.from.date, flight.to.date);
  return (
    <li
      id={`booking-${flight.id}`}
      tabIndex={-1}
      data-print="keep"
      className="scroll-mt-24 overflow-hidden rounded-lg bg-mist focus:outline-accent"
    >
      <p className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 pt-3">
        <span className="num font-bold">{formatDate(flight.from.date)}</span>
        <span className="text-sm text-ink-2">
          {flight.airline} <span className="num font-bold text-ink">{flight.number}</span>
        </span>
      </p>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 px-4 pt-1 pb-3">
        <End end={flight.from} label="出発" site={sites[flight.from.code]} />
        <Plane size={18} aria-hidden className="mt-2 text-accent" />
        <End
          end={flight.to}
          label="到着"
          align="right"
          shift={dayShift > 0 ? `${formatDate(flight.to.date)}着` : undefined}
          site={sites[flight.to.code]}
        />
      </div>
      <div className="perforation mx-4 flex flex-wrap items-center gap-x-4 gap-y-1 py-2 text-sm">
        <span className="text-ink-2">
          飛行時間 <span className="num font-bold text-ink">{formatDuration(minutes)}</span>
        </span>
        {flight.unconfirmed && <Unconfirmed />}
      </div>
      {flight.note && <p className="px-4 pb-3 text-sm">{flight.note}</p>}
    </li>
  );
}

function End({
  end,
  label,
  align = "left",
  shift,
  site,
}: {
  end: FlightEnd;
  label: string;
  align?: "left" | "right";
  shift?: string;
  /** Official website of the airport, when the trip lists one. The airport name links to it. */
  site?: string;
}) {
  const right = align === "right";
  return (
    <div className={right ? "text-right" : ""}>
      <p
        className={`num flex flex-wrap items-baseline gap-x-2 text-2xl leading-tight font-bold ${right ? "justify-end" : ""}`}
      >
        <span className="sr-only">{label}</span>
        <span className="tracking-tight [font-stretch:115%]">{end.code}</span>
        <time dateTime={`${end.date}T${end.time}`}>{end.time}</time>
      </p>
      {shift && <p className="num text-xs font-bold text-accent">{shift}</p>}
      <p className="mt-1 text-sm font-bold">
        {site ? (
          <>
            <a
              href={site}
              target="_blank"
              rel="noopener noreferrer"
              className="hit underline decoration-accent/35 decoration-1 underline-offset-[5px] hover:decoration-accent print:no-underline"
            >
              <Globe
                size={13}
                aria-hidden
                className="mr-1 inline align-[-1px] text-accent print:hidden"
              />
              {end.airport}
              <span className="sr-only">の空港の公式サイト</span>
            </a>
            <span className="hidden text-xs font-normal break-all text-ink-2 print:block">
              {site}
            </span>
          </>
        ) : (
          end.airport
        )}
      </p>
      {end.terminal && <p className="text-xs text-ink-2">{end.terminal}</p>}
    </div>
  );
}

function StayRow({ stay }: { stay: Stay }) {
  const nights = daysBetween(stay.checkIn.date, stay.checkOut.date);
  return (
    <li
      id={`booking-${stay.id}`}
      tabIndex={-1}
      data-print="keep"
      className="flex scroll-mt-24 gap-3 border-b border-rule py-4 focus:outline-accent"
    >
      <span
        aria-hidden
        className="grid size-8 shrink-0 place-items-center rounded-full bg-mist text-accent print:hidden"
      >
        <BedDouble size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <h4 className="text-lg font-bold">{stay.name}</h4>
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-ink-2">
          <span>{stay.area}</span>
          <span className="num font-bold text-ink">{nights}泊</span>
        </p>
        <dl className="mt-2 grid grid-cols-2 gap-2">
          <div className="rounded-md bg-mist px-3 py-1">
            <dt className="text-xs text-ink-2">チェックイン</dt>
            <dd className="num text-sm font-bold">
              {formatDate(stay.checkIn.date)}
              {stay.checkIn.time && <span className="block">{stay.checkIn.time}</span>}
            </dd>
          </div>
          <div className="rounded-md bg-mist px-3 py-1">
            <dt className="text-xs text-ink-2">チェックアウト</dt>
            <dd className="num text-sm font-bold">
              {formatDate(stay.checkOut.date)}
              {stay.checkOut.time && <span className="block">{stay.checkOut.time}</span>}
            </dd>
          </div>
        </dl>
        {stay.note && <p className="mt-2">{stay.note}</p>}
        <p className="mt-2 flex flex-wrap items-center gap-2">
          {stay.unconfirmed && <Unconfirmed />}
          <MapLink query={stay.mapQuery} name={stay.name} />
        </p>
      </div>
    </li>
  );
}
