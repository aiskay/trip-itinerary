import { BedDouble, Plane, Ticket } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { RESERVATION_KIND } from "../lib/category";
import { daysBetween, elapsedMinutes, formatDate, formatDuration } from "../lib/time";
import type { Flight, FlightEnd, Reservation, Stay, Trip } from "../types/trip";
import { MapLink, SiteLink, Unconfirmed } from "./Marks";
import { useVouchers, voucherNote, type Vouchers } from "../lib/vouchers";
import { VIEW } from "./classes";
import { Note } from "./Note";
import { NoteText } from "./NoteText";
import { SectionHead, Tile } from "./Tile";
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
  const reservations = [...(trip.reservations ?? [])].sort((a, b) =>
    `${a.date} ${a.time ?? ""}`.localeCompare(`${b.date} ${b.time ?? ""}`),
  );

  const note = voucherNote(vouchers);

  return (
    <section aria-labelledby="bookings-heading" className={VIEW}>
      <header className="page-head">
        <h2 id="bookings-heading">予約</h2>
        {note && <Note {...note} className="mt-3 print:hidden" />}
      </header>

      <div className="section">
        <SectionHead
          lang="en"
          icon={Plane}
          category="move"
          title="Flights"
          count={trip.flights.length}
        />
        {trip.flightsNote && (
          <Note kind="info" text={trip.flightsNote} className="-mt-1 mb-3 px-1" />
        )}
        <ol className="stack lg:grid lg:grid-cols-2">
          {trip.flights.map((flight) => (
            <FlightTicket
              key={flight.id}
              flight={flight}
              sites={trip.airportWebsites ?? {}}
              vouchers={vouchers}
            />
          ))}
        </ol>

        <SectionHead
          lang="en"
          icon={BedDouble}
          category="stay"
          title="Hotels"
          count={trip.stays.length}
        />
        <ol className="stack lg:grid lg:grid-cols-2">
          {trip.stays.map((stay) => (
            <StayRow key={stay.id} stay={stay} vouchers={vouchers} />
          ))}
        </ol>

        {reservations.length > 0 && (
          <>
            <SectionHead
              lang="en"
              icon={Ticket}
              category="see"
              title="Tickets & Tours"
              count={reservations.length}
            />
            <ol className="stack lg:grid lg:grid-cols-2">
              {reservations.map((reservation) => (
                <ReservationRow
                  key={reservation.id}
                  reservation={reservation}
                  vouchers={vouchers}
                />
              ))}
            </ol>
          </>
        )}
      </div>
    </section>
  );
}

/**
 * One booking. Its id is where "予約詳細" in the timeline lands (#bookings/<id>), and it is never
 * split across printed pages.
 */
function BookingCard({ id, children }: { id: string; children: ReactNode }) {
  return (
    <li
      id={`booking-${id}`}
      tabIndex={-1}
      data-print="keep"
      className="card focus:outline-2 focus:outline-accent"
    >
      {children}
    </li>
  );
}

/** 搭乗券: 便名と日付、空港コードを結ぶ線、両端の時刻と空港。 */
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
    <BookingCard id={flight.id}>
      <div className="pass-top">
        <h4 className="who">
          <small>{flight.airline}</small>
          <b className="num">{flight.number}</b>
        </h4>
        <span className="date num">{formatDate(flight.from.date)}</span>
      </div>
      <div className="pass-route" aria-hidden>
        <span className="code">{flight.from.code}</span>
        <span className="pass-line">
          <Plane size="1em" />
        </span>
        <span className="code">{flight.to.code}</span>
      </div>
      <div className="pass-times">
        <End end={flight.from} label="出発" site={sites[flight.from.code]} />
        <span className="mid">
          <span className="sr-only">飛行時間 </span>
          {formatDuration(minutes)}
        </span>
        <End
          end={flight.to}
          label="到着"
          right
          shift={dayShift > 0 ? `${formatDate(flight.to.date)}着` : undefined}
          site={sites[flight.to.code]}
        />
      </div>
      {flight.note && <NoteText note={flight.note} className="card-text text-sm" />}
      {flight.unconfirmed && (
        <p className="mt-3">
          <Unconfirmed />
        </p>
      )}
      <VoucherList booking={flight.id} name={`${flight.number}便`} vouchers={vouchers} />
    </BookingCard>
  );
}

function End({
  end,
  label,
  right = false,
  shift,
  site,
}: {
  end: FlightEnd;
  label: string;
  right?: boolean;
  shift?: string;
  /** Official website of the airport, when the trip lists one. The airport name links to it. */
  site?: string;
}) {
  return (
    <span className={`t ${right ? "r" : ""}`}>
      <span className="sr-only">
        {label} {end.code}{" "}
      </span>
      <time dateTime={`${end.date}T${end.time}`}>{end.time}</time>
      {shift && <small className="shift">{shift}</small>}
      <small>
        {site ? (
          <>
            <a
              href={site}
              target="_blank"
              rel="noopener noreferrer"
              className="hit underline decoration-ink-3 decoration-1 underline-offset-[4px] hover:decoration-accent print:no-underline"
            >
              {end.airport}
              <span className="sr-only">の空港の公式サイト</span>
            </a>
            <span className="hidden break-all print:block">{site}</span>
          </>
        ) : (
          end.airport
        )}
        {end.terminal && (
          <>
            <br />
            {end.terminal}
          </>
        )}
      </small>
    </span>
  );
}

function StayRow({ stay, vouchers }: { stay: Stay; vouchers: Vouchers }) {
  const nights = daysBetween(stay.checkIn.date, stay.checkOut.date);
  return (
    <BookingCard id={stay.id}>
      <div className="card-head">
        <Tile kind="stay" />
        <div className="card-title">
          <h4>{stay.name}</h4>
          <p className="card-sub">
            <span>{stay.area}</span>
            <b className="num text-ink">{nights}泊</b>
          </p>
        </div>
        <MapLink query={stay.mapQuery} name={stay.name} />
      </div>
      <dl className="rows">
        {(
          [
            ["チェックイン", stay.checkIn],
            ["チェックアウト", stay.checkOut],
          ] as const
        ).map(([term, at]) => (
          <div key={term}>
            <dt>{term}</dt>
            <dd className="num">
              {formatDate(at.date)}
              {at.time && ` ${at.time}`}
            </dd>
          </div>
        ))}
      </dl>
      {stay.note && <NoteText note={stay.note} className="card-text text-sm" />}
      {stay.unconfirmed && (
        <p className="mt-3">
          <Unconfirmed />
        </p>
      )}
      <VoucherList booking={stay.id} name={stay.name} vouchers={vouchers} />
    </BookingCard>
  );
}

/** 予約の必要な観光施設・ツアー・列車・レストラン。ホテルと同じ形で、日時と予約の方法を出す。 */
function ReservationRow({
  reservation: r,
  vouchers,
}: {
  reservation: Reservation;
  vouchers: Vouchers;
}) {
  return (
    <BookingCard id={r.id}>
      <div className="card-head">
        <Tile kind={RESERVATION_KIND[r.kind]} />
        <div className="card-title">
          <h4>{r.name}</h4>
          <p className="card-sub">{r.area}</p>
        </div>
      </div>
      <dl className="rows">
        <div>
          <dt>日時</dt>
          <dd className="num">
            {formatDate(r.date)}
            {r.time && ` ${r.time}`}
          </dd>
        </div>
      </dl>
      {r.howToBook && (
        <div className="mt-3 rounded-md bg-mist px-3 py-2">
          <p className="text-xs text-ink-2">予約の方法</p>
          <p className="text-sm">{r.howToBook}</p>
        </div>
      )}
      {r.note && <NoteText note={r.note} className="card-text text-sm" />}
      {(r.unconfirmed || r.website) && (
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          {r.website && <SiteLink href={r.website} name={r.name} />}
          {r.unconfirmed && <Unconfirmed />}
        </p>
      )}
      <VoucherList booking={r.id} name={r.name} vouchers={vouchers} />
    </BookingCard>
  );
}
