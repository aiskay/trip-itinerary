import {
  BedDouble,
  Compass,
  Globe,
  Landmark,
  Plane,
  Ticket,
  TrainFront,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import { useEffect } from "react";
import { daysBetween, elapsedMinutes, formatDate, formatDuration } from "../lib/time";
import type { Flight, FlightEnd, Reservation, Stay, Trip } from "../types/trip";
import { BLOCK_TITLE, VIEW_SECTION, VIEW_TITLE } from "./classes";
import { MapLink, SiteLink, Unconfirmed } from "./Marks";
import { useVouchers, voucherNote, type Vouchers } from "../lib/vouchers";
import { VoucherList } from "./Vouchers";

/** 予約: フライト、ホテル、観光・ツアー。予約番号や氏名は載せない（docs/content-and-data.md）。 */
export function Bookings({ trip, focus }: { trip: Trip; focus?: string }) {
  const vouchers = useVouchers(trip.title);
  // Arriving from "予約詳細" in the timeline: bring that booking into view.
  useEffect(() => {
    if (!focus) return;
    const target = document.getElementById(`booking-${focus}`);
    target?.scrollIntoView({ block: "start" });
    target?.focus({ preventScroll: true });
    // Light the card's edge once, so the eye lands on the booking that was asked for.
    target?.classList.remove("flash");
    const frame = requestAnimationFrame(() => target?.classList.add("flash"));
    return () => cancelAnimationFrame(frame);
  }, [focus]);

  return (
    <section aria-labelledby="bookings-heading" className={VIEW_SECTION}>
      <h2 id="bookings-heading" className={VIEW_TITLE}>
        予約
      </h2>
      <p className="mt-1 text-sm text-ink-2">
        時刻はすべて現地時間。<span className="print:hidden">{voucherNote(vouchers)}</span>
      </p>

      <h3 className={`${BLOCK_TITLE} mt-8 flex items-center gap-2`}>
        <Plane size={18} aria-hidden className="text-ink-2" />
        フライト
      </h3>
      {trip.flightsNote && <p className="mt-1 text-sm text-ink-2">{trip.flightsNote}</p>}
      <ol className="mt-3 grid gap-3 lg:grid-cols-2">
        {trip.flights.map((flight) => (
          <FlightTicket
            key={flight.id}
            flight={flight}
            sites={trip.airportWebsites ?? {}}
            vouchers={vouchers}
          />
        ))}
      </ol>

      <h3 className={`${BLOCK_TITLE} mt-12 flex items-center gap-2`}>
        <BedDouble size={18} aria-hidden className="text-ink-2" />
        ホテル
      </h3>
      <ol className="mt-3 grid gap-3 lg:grid-cols-2">
        {trip.stays.map((stay) => (
          <StayRow key={stay.id} stay={stay} vouchers={vouchers} />
        ))}
      </ol>

      {trip.reservations && trip.reservations.length > 0 && (
        <>
          <h3 className={`${BLOCK_TITLE} mt-12 flex items-center gap-2`}>
            <Ticket size={18} aria-hidden className="text-ink-2" />
            観光・ツアー
          </h3>
          <ol className="mt-3 grid gap-3 lg:grid-cols-2">
            {[...trip.reservations]
              .sort((a, b) =>
                `${a.date} ${a.time ?? ""}`.localeCompare(`${b.date} ${b.time ?? ""}`),
              )
              .map((reservation) => (
                <ReservationRow
                  key={reservation.id}
                  reservation={reservation}
                  vouchers={vouchers}
                />
              ))}
          </ol>
        </>
      )}
    </section>
  );
}

/**
 * 予約票。搭乗券に似せた形が意味を持つ唯一の場所なので、ここだけ地の色で囲う。
 * 一覧で何枚も見比べるので、空港コードと時刻を 1 行にまとめて低く保つ。
 */
function FlightTicket({
  flight,
  sites,
  vouchers,
}: {
  flight: Flight;
  sites: Record<string, string>;
  vouchers: Vouchers;
}) {
  const minutes = elapsedMinutes(flight.from, flight.to);
  const dayShift = daysBetween(flight.from.date, flight.to.date);
  return (
    <li
      id={`booking-${flight.id}`}
      tabIndex={-1}
      data-print="keep"
      className="scroll-mt-24 overflow-hidden rounded-lg bg-paper focus:outline-accent"
    >
      <p className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 pt-3">
        <span className="num font-bold">{formatDate(flight.from.date)}</span>
        <span className="text-sm text-ink-2">
          {flight.airline} <span className="num font-bold text-ink">{flight.number}</span>
        </span>
      </p>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 px-4 pt-1 pb-3">
        <End end={flight.from} label="出発" site={sites[flight.from.code]} />
        <Plane size={18} aria-hidden className="mt-2 text-ink-2" />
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
      <div className="px-4 pb-3 empty:hidden">
        <VoucherList booking={flight.id} name={`${flight.number}便`} vouchers={vouchers} />
      </div>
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
                className="mr-1 inline align-[-1px] text-ink-2 print:hidden"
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

function StayRow({ stay, vouchers }: { stay: Stay; vouchers: Vouchers }) {
  const nights = daysBetween(stay.checkIn.date, stay.checkOut.date);
  return (
    <li
      id={`booking-${stay.id}`}
      tabIndex={-1}
      data-print="keep"
      className="flex scroll-mt-24 gap-3 rounded-lg bg-paper p-4 focus:outline-accent"
    >
      <span
        aria-hidden
        className="grid size-8 shrink-0 place-items-center rounded-full bg-mist text-ink-2 print:hidden"
      >
        <BedDouble size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <h4 className="text-lg font-bold">{stay.name}</h4>
            <p className="flex flex-wrap items-center gap-x-3 text-sm text-ink-2">
              <span>{stay.area}</span>
              <span className="num font-bold text-ink">{nights}泊</span>
            </p>
          </div>
          <MapLink query={stay.mapQuery} name={stay.name} icon />
        </div>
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
        {stay.unconfirmed && (
          <p className="mt-2">
            <Unconfirmed />
          </p>
        )}
        <VoucherList booking={stay.id} name={stay.name} vouchers={vouchers} />
      </div>
    </li>
  );
}

const RESERVATION_ICONS: Record<Reservation["kind"], LucideIcon> = {
  sight: Landmark,
  tour: Compass,
  train: TrainFront,
  restaurant: UtensilsCrossed,
};

/** 予約の必要な観光施設・ツアー・列車・レストラン。ホテルと同じ形で、日時と予約の方法を出す。 */
function ReservationRow({
  reservation: r,
  vouchers,
}: {
  reservation: Reservation;
  vouchers: Vouchers;
}) {
  const Icon = RESERVATION_ICONS[r.kind];
  return (
    <li
      id={`booking-${r.id}`}
      tabIndex={-1}
      data-print="keep"
      className="flex scroll-mt-24 gap-3 rounded-lg bg-paper p-4 focus:outline-accent"
    >
      <span
        aria-hidden
        className="grid size-8 shrink-0 place-items-center rounded-full bg-mist text-ink-2 print:hidden"
      >
        <Icon size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <h4 className="text-lg font-bold">{r.name}</h4>
        <p className="flex flex-wrap items-center gap-x-3 text-sm text-ink-2">
          <span>{r.area}</span>
          <span className="num font-bold text-ink">
            {formatDate(r.date)}
            {r.time && <span className="ml-2">{r.time}</span>}
          </span>
        </p>
        {r.howToBook && (
          <div className="mt-2 rounded-md bg-mist px-3 py-2">
            <p className="text-xs text-ink-2">予約の方法</p>
            <p className="text-sm">{r.howToBook}</p>
          </div>
        )}
        {r.note && <p className="mt-2">{r.note}</p>}
        {(r.unconfirmed || r.website) && (
          <p className="mt-2 flex flex-wrap items-center gap-2">
            {r.unconfirmed && <Unconfirmed />}
            {r.website && <SiteLink href={r.website} name={r.name} />}
          </p>
        )}
        <VoucherList booking={r.id} name={r.name} vouchers={vouchers} />
      </div>
    </li>
  );
}
