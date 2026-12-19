import { BookOpen, ChevronRight, Clock, Map as MapIcon, Mountain } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { CATEGORY_OF, stopKind } from "../lib/category";
import { placeFacts } from "../lib/place";
import { routeHref } from "../lib/route";
import { bookingOf, flightEndOf, flightOf, stayOf } from "../lib/stop";
import {
  clockIn,
  dayLabel,
  differenceFromHome,
  elapsedMinutes,
  formatDate,
  formatDuration,
  nextEntryIndex,
  offsetLabel,
  todayIn,
  zoneName,
} from "../lib/time";
import type { Day, Entry, Flight, Move, Rate, Stop, Trip } from "../types/trip";
import { CountryMark } from "./Flag";
import { MapLink, SiteLink, Unconfirmed, UnconfirmedNote } from "./Marks";
import { MODES } from "./modes";
import { Photo, PhotoCredit } from "./Photo";
import { EM } from "./kinds";
import { NoteText } from "./NoteText";
import { Tile } from "./Tile";

type Props = {
  trip: Trip;
  day: Day;
  number: number;
  /** For the rail's done / next marks and the "Now" line. Omitted when printing every day. */
  now?: number;
  /** Panel id/label wiring for the day tabs; omitted when printing every day. */
  tabbed?: boolean;
  /** Link to this day's area on the map page. */
  mapHref?: string;
  ref?: Ref<HTMLElement>;
};

/** Where an entry stands on the rail: past (filled dot), the next stop (ring), or later (grey diamond). */
type State = "done" | "next" | "later";

type Row =
  | { kind: "entry"; entry: Entry; index: number; state: State }
  | { kind: "now"; now: number };

/**
 * 1 日の旅程。左のレールに予定が並び、済んだ予定は塗りの丸、次の予定は輪、先の予定は灰色の菱形。
 * 予定は種類の札を載せたカード、移動はレールの上の乗り物の丸と 1 行の文。
 */
export function DayPlan({ trip, day, number, now, tabbed = false, mapHref, ref }: Props) {
  const nextIndex = now === undefined ? -1 : nextEntryIndex(day, now);
  const past = now !== undefined && todayIn(day.timeZone, now) > day.date;
  const diff = differenceFromHome(day.timeZone, trip.homeTimeZone, day.date);
  const rates = trip.budget?.rates ?? [];
  const headingId = `day-${number}-heading`;
  const country = day.country ? trip.countries?.[day.country] : undefined;

  const stateOf = (index: number): State => {
    if (past) return "done";
    if (nextIndex < 0) return "later";
    return index < nextIndex ? "done" : index === nextIndex ? "next" : "later";
  };
  const arriving = overnightFlight(trip, day);
  const rows: Row[] = [];
  day.entries.forEach((entry, index) => {
    if (index === nextIndex && now !== undefined) rows.push({ kind: "now", now });
    rows.push({ kind: "entry", entry, index, state: stateOf(index) });
  });
  if (nextIndex === day.entries.length && now !== undefined) rows.push({ kind: "now", now });

  return (
    <section
      ref={ref}
      id={tabbed ? "day-panel" : undefined}
      role={tabbed ? "tabpanel" : undefined}
      aria-labelledby={tabbed ? `day-tab-${number}` : headingId}
      data-print="day"
      className="pb-12 md:mx-auto md:max-w-measure lg:mx-0 lg:max-w-none"
    >
      <header className="day-head">
        <h2 id={tabbed ? undefined : headingId}>
          <span className="sr-only">{dayLabel(number, day.date)} </span>
          {day.area}
          <CountryMark flag={country?.flag} emblem={country?.emblem} />
        </h2>
        <p className="day-meta">
          {/* On screen the chosen tab says which day it is; on paper there are no tabs. */}
          <b lang="en" aria-hidden className="print-only">
            Day {number}
          </b>
          <span aria-hidden className="num">
            {formatDate(day.date)}
          </span>
          {day.country && <span>{day.country}</span>}
        </p>
        {day.summary && <p className="day-summary">{day.summary}</p>}
        <ul className="chips">
          <li className="chip">
            <Clock size={EM} aria-hidden />
            <span lang="en">Local time</span>
            <b className="num">{offsetLabel(day.timeZone, day.date)}</b>
            {diff && <span>（{diff}）</span>}
          </li>
          {day.altitude !== undefined && (
            <li className="chip">
              <Mountain size={EM} aria-hidden />
              標高<b className="num">{day.altitude.toLocaleString("ja-JP")}m</b>
            </li>
          )}
          {mapHref && (
            <li className="xl:hidden print:hidden">
              <a href={mapHref} className="chip link hit">
                <MapIcon size={EM} aria-hidden />
                この日の地図
              </a>
            </li>
          )}
        </ul>
      </header>

      {/* Re-mounted per day so the cards rise in again when another day is opened. */}
      <ol key={number} className="tl rise">
        {arriving && <MoveRow move={arriving} state={stateOf(0)} />}
        {rows.map((row) => {
          if (row.kind === "now") return <NowRow key="now" day={day} now={row.now} />;
          const { entry, index, state } = row;
          return entry.kind === "stop" ? (
            <StopRow
              key={index}
              trip={trip}
              stop={entry}
              day={day}
              rates={rates}
              state={state}
              linkBooking={isFirstMention(day, index)}
            />
          ) : (
            <MoveRow key={index} move={entry} state={state} />
          );
        })}
      </ol>
    </section>
  );
}

/** A flight, stay or reservation is linked once per day: on its first stop, not again on arrival. */
function isFirstMention(day: Day, index: number) {
  const ref = (e: Entry) => (e.kind === "stop" ? bookingOf(e) : undefined);
  const id = ref(day.entries[index]);
  return id !== undefined && day.entries.findIndex((e) => ref(e) === id) === index;
}

/**
 * What the map button searches for: the place's own search words, else the hotel's, else the
 * airport of the flight (its IATA code finds it reliably), else the stop's coordinates.
 */
function mapTarget(trip: Trip, stop: Stop): { query: string; name: string } | undefined {
  if (stop.place?.mapQuery) return { query: stop.place.mapQuery, name: stop.place.name };
  const stay = stayOf(trip, stop);
  if (stay) return { query: stay.mapQuery, name: stay.name };
  const end = flightEndOf(trip, stop);
  if (end) return { query: `${end.code} airport`, name: `${end.airport}の空港` };
  if (stop.at) return { query: `${stop.at[1]},${stop.at[0]}`, name: stop.title };
  return undefined;
}

function StopRow({
  trip,
  stop,
  day,
  rates,
  state,
  linkBooking,
}: {
  trip: Trip;
  stop: Stop;
  day: Day;
  rates: Rate[];
  state: State;
  linkBooking: boolean;
}) {
  const kind = stopKind(trip, stop);
  const otherZone = stop.timeZone !== day.timeZone ? stop.timeZone : undefined;
  const booking = linkBooking ? bookingOf(stop) : undefined;
  const map = mapTarget(trip, stop);
  const flight = flightOf(trip, stop);
  const stay = stayOf(trip, stop);
  const place = stop.place;
  const facts = place ? placeFacts(place, rates) : [];
  const checkingIn = stay && stay.checkIn.date === day.date && stop.time === stay.checkIn.time;

  const sub: ReactNode[] = [];
  if (state === "next") {
    sub.push(
      <span key="next" lang="en" className="is-next">
        Next
      </span>,
    );
  }
  if (flight) {
    sub.push(<span key="airline">{flight.airline}</span>);
    sub.push(
      <span key="number" className="num">
        {flight.number}
      </span>,
    );
  } else if (stay) {
    sub.push(<span key="area">{stay.area}</span>);
  }
  if (place?.stay) {
    sub.push(
      <span key="stay">
        所要時間 <b className="num">{formatDuration(place.stay)}</b>
      </span>,
    );
  }
  if (otherZone) sub.push(<span key="zone">{zoneName(otherZone, day.date)}の時刻</span>);

  const links = [
    booking && (
      <a
        key="booking"
        href={routeHref({ view: "bookings", param: booking })}
        className="more hit print:hidden"
      >
        予約詳細
        <ChevronRight size={EM} aria-hidden />
      </a>
    ),
    stop.guide && (
      <a
        key="guide"
        href={routeHref({ view: "guide", param: stop.guide })}
        className="more hit print:hidden"
      >
        <BookOpen size={EM} aria-hidden className="mr-1" />
        ガイドを読む
        <ChevronRight size={EM} aria-hidden />
      </a>
    ),
    place?.website && <SiteLink key="site" href={place.website} name={place.name} />,
  ].filter(Boolean);

  return (
    <li className={`tl-stop is-${state}`}>
      <span aria-hidden className="node" />
      <article className="card" data-cat={CATEGORY_OF[kind]}>
        <div className="card-head">
          <Tile kind={kind} />
          <div className="card-title">
            <h3>{stop.title}</h3>
            {sub.length > 0 && <p className="card-sub">{sub}</p>}
          </div>
          {stop.time && (
            <time dateTime={`${day.date}T${stop.time}`} className="card-time">
              {stop.time}
            </time>
          )}
        </div>
        {stop.unconfirmed && (
          <p className="mt-2">
            <Unconfirmed />
          </p>
        )}
        {flight && <FlightRows flight={flight} stop={stop} />}
        {checkingIn && (
          <dl className="rows">
            <div>
              <dt>チェックアウト</dt>
              <dd className="num">
                {formatDate(stay.checkOut.date)}
                {stay.checkOut.time && ` ${stay.checkOut.time}`}
              </dd>
            </div>
          </dl>
        )}
        {stop.note && <NoteText note={stop.note} className="card-text" />}
        {place?.description && <p className="card-text">{place.description}</p>}
        {place?.highlights && place.highlights.length > 0 && (
          <ul className="points">
            {place.highlights.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        )}
        {facts.length > 0 && (
          <dl className="rows">
            {facts.map(([term, value]) => (
              <div key={term}>
                <dt>{term}</dt>
                <dd className="num">{value}</dd>
              </div>
            ))}
          </dl>
        )}
        {place?.unconfirmed && (
          <p className="mt-3 flex flex-wrap items-center gap-2">
            <UnconfirmedNote />
          </p>
        )}
        {(links.length > 0 || map) && (
          <div className="card-foot">
            {links.length > 0 && <div className="links">{links}</div>}
            {map && <MapLink query={map.query} name={map.name} />}
          </div>
        )}
        {place?.photo && (
          <figure className="card-photo">
            <Photo
              photo={place.photo}
              sizes="(min-width: 768px) 560px, calc(100vw - 60px)"
              className="size-full"
            />
            <figcaption>
              <PhotoCredit id={place.photo.credit} className="credit" />
            </figcaption>
          </figure>
        )}
      </article>
    </li>
  );
}

/** 出発 and 到着 of a flight; the far end also gets its date and time (the near end's time is the card's). */
function FlightRows({ flight, stop }: { flight: Flight; stop: Stop }) {
  const arriving = stop.time === flight.to.time;
  const end = (label: string, e: Flight["from"], far: boolean) => (
    <div>
      <dt>{label}</dt>
      <dd>
        {e.airport}
        <span className="num ml-2 text-ink-2">{e.code}</span>
        {far && (
          <small className="num">
            {formatDate(e.date)} {e.time}
          </small>
        )}
      </dd>
    </div>
  );
  return (
    <dl className="rows">
      {end("出発", flight.from, arriving)}
      {end("到着", flight.to, !arriving)}
    </dl>
  );
}

/**
 * 前の日に出発してこの日に着く便。到着の予定の前に、飛行機の区間を続きとして引く。
 * 出発の日付と空港は便のデータから作るので、旅程データに書き足さなくてよい。
 */
function overnightFlight(trip: Trip, day: Day): Move | undefined {
  const first = day.entries[0];
  if (first?.kind !== "stop") return undefined;
  const flight = flightOf(trip, first);
  if (!flight || flight.from.date >= day.date) return undefined;
  const { from, to } = flight;
  return {
    kind: "move",
    mode: "flight",
    duration: elapsedMinutes(from, to),
    label: `${flight.number}便で${to.airport}へ`,
    note: `${formatDate(from.date)} ${from.time}に${from.airport}を出発`,
  };
}

/** 移動: レールの上の乗り物の丸と、1 行の文。 */
function MoveRow({ move, state }: { move: Move; state: State }) {
  const { icon: Icon, name } = MODES[move.mode];
  return (
    <li
      data-cat="move"
      className={`tl-move is-${state === "done" ? "done" : "later"} ${move.mode === "flight" ? "leg-air" : ""}`}
    >
      <span aria-hidden className="move-icon">
        <Icon size={EM} />
      </span>
      <div className="move-body">
        <p>
          <span className="sr-only">移動: </span>
          {move.label ?? name}
          {!!move.duration && <span className="dur">{formatDuration(move.duration)}</span>}
          {move.unconfirmed && (
            <span className="ml-2">
              <Unconfirmed />
            </span>
          )}
        </p>
        {move.note && <NoteText note={move.note} className="move-note" />}
      </div>
    </li>
  );
}

/** いま: 次の予定の手前に、旅の色の線を引く。 */
function NowRow({ day, now }: { day: Day; now: number }) {
  const time = clockIn(day.timeZone, now);
  return (
    <li className="tl-now is-done" data-print="hide">
      <span className="now-pill">
        <span lang="en">Now</span> <time>{time}</time>
        <span className="sr-only">（現地時間）</span>
      </span>
      <span aria-hidden className="now-line" />
    </li>
  );
}
