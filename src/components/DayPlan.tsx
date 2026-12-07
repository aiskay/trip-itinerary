import { BedDouble, Clock, Map as MapIcon, Mountain, Ticket } from "lucide-react";
import { Fragment, type CSSProperties } from "react";
import { formatMoney, formatYen, toYen } from "../lib/money";
import { routeHref } from "../lib/route";
import {
  clockIn,
  differenceFromHome,
  formatDate,
  formatDuration,
  nextEntryIndex,
  offsetLabel,
  zoneName,
} from "../lib/time";
import type { Day, Entry, Money, Move, Place, Rate, Stop, Trip } from "../types/trip";
import { ACTION, ICON_ACTION } from "./classes";
import { MapLink, SiteLink, Unconfirmed } from "./Marks";
import { MODES } from "./modes";
import { Photo, PhotoCredit } from "./Photo";

/** Three columns: time | track (the line, stations, vehicles) | content. */
const ROW = "grid grid-cols-[var(--spacing-time)_var(--spacing-track)_minmax(0,1fr)] gap-x-3";

type Props = {
  trip: Trip;
  day: Day;
  number: number;
  now: number;
  /** Panel id/label wiring for the day tabs; omitted when printing every day. */
  tabbed?: boolean;
  /** Link to this day's area on the map page. */
  mapHref?: string;
};

type Row = { kind: "entry"; entry: Entry; index: number } | { kind: "now" };

export function DayPlan({ trip, day, number, now, tabbed = false, mapHref }: Props) {
  const nextIndex = nextEntryIndex(day, now);
  const diff = differenceFromHome(day.timeZone, trip.homeTimeZone, day.date);
  const rates = trip.budget?.rates ?? [];
  const headingId = `day-${number}-heading`;

  const rows: Row[] = [];
  day.entries.forEach((entry, index) => {
    if (index === nextIndex) rows.push({ kind: "now" });
    rows.push({ kind: "entry", entry, index });
  });
  if (nextIndex === day.entries.length) rows.push({ kind: "now" });

  return (
    <section
      id={tabbed ? "day-panel" : undefined}
      role={tabbed ? "tabpanel" : undefined}
      aria-labelledby={tabbed ? `day-tab-${number}` : headingId}
      data-print="day"
      className="px-4 pt-8 pb-12 md:mx-auto md:max-w-measure md:px-0 lg:mx-0 lg:pt-0"
    >
      <header className="mb-6">
        <div className="flex items-center justify-between gap-3">
          <p
            aria-hidden
            className="flex flex-wrap items-baseline gap-x-3 text-sm font-bold text-accent"
          >
            <span className="num">{number}日目</span>
            <span className="num">{formatDate(day.date)}</span>
          </p>
          {mapHref && (
            <a href={mapHref} className={`${ACTION} shrink-0 xl:hidden print:hidden`}>
              <MapIcon size={14} aria-hidden className="text-accent" />
              この日の地図
            </a>
          )}
        </div>
        <h2 id={tabbed ? undefined : headingId} className="mt-1 text-3xl font-bold tracking-wide">
          <span className="sr-only">
            {number}日目 {formatDate(day.date)}{" "}
          </span>
          {day.area}
        </h2>
        {day.summary && <p className="mt-2">{day.summary}</p>}
        <ul className="mt-3 flex flex-wrap gap-2 text-xs">
          <li className="inline-flex items-center gap-1 rounded-full bg-mist px-3 py-1">
            <Clock size={12} aria-hidden className="text-ink-2" />
            <span>
              現地時間 <span className="num font-bold">{offsetLabel(day.timeZone, day.date)}</span>
              {diff && <span className="text-ink-2">（{diff}）</span>}
            </span>
          </li>
          {day.altitude !== undefined && (
            <li className="inline-flex items-center gap-1 rounded-full bg-mist px-3 py-1">
              <Mountain size={12} aria-hidden className="text-ink-2" />
              <span>
                標高 <span className="num font-bold">{day.altitude.toLocaleString("ja-JP")}</span>m
              </span>
            </li>
          )}
        </ul>
      </header>

      <ol>
        {rows.map((row, i) => {
          const edge =
            rows.length === 1
              ? "track-solo"
              : i === 0
                ? "track-start"
                : i === rows.length - 1
                  ? "track-end"
                  : "";
          const style = { "--i": i } as CSSProperties;
          if (row.kind === "now") {
            return <NowRow key="now" day={day} now={now} edge={edge} style={style} />;
          }
          const { entry, index } = row;
          return (
            <Fragment key={index}>
              {entry.kind === "stop" ? (
                <StopRow
                  trip={trip}
                  stop={entry}
                  day={day}
                  rates={rates}
                  linkBooking={isFirstMention(day, index)}
                  edge={edge}
                  style={style}
                />
              ) : (
                <MoveRow move={entry} edge={edge} style={style} />
              )}
            </Fragment>
          );
        })}
      </ol>
      <p className="mt-4 text-xs text-ink-2">
        時刻はすべて現地時間。時間帯が異なる予定には時間帯名を併記。
      </p>
    </section>
  );
}

/** A flight or stay is linked once per day: on its first stop, not again on arrival. */
function isFirstMention(day: Day, index: number) {
  const ref = (e: Entry) => (e.kind === "stop" ? (e.flight ?? e.stay) : undefined);
  const id = ref(day.entries[index]);
  return id !== undefined && day.entries.findIndex((e) => ref(e) === id) === index;
}

type RowProps = { edge: string; style: CSSProperties };

/**
 * What the map button searches for: the place's own search words, else the hotel's, else the
 * airport of the flight (its IATA code finds it reliably), else the stop's coordinates.
 */
function mapTarget(trip: Trip, stop: Stop): { query: string; name: string } | undefined {
  if (stop.place?.mapQuery) return { query: stop.place.mapQuery, name: stop.place.name };
  if (stop.stay) {
    const stay = trip.stays.find((s) => s.id === stop.stay);
    if (stay) return { query: stay.mapQuery, name: stay.name };
  }
  if (stop.flight) {
    const flight = trip.flights.find((f) => f.id === stop.flight);
    if (flight) {
      const end = stop.time === flight.to.time ? flight.to : flight.from;
      return { query: `${end.code} airport`, name: `${end.airport}の空港` };
    }
  }
  if (stop.at) return { query: `${stop.at[1]},${stop.at[0]}`, name: stop.title };
  return undefined;
}

function StopRow({
  trip,
  stop,
  day,
  rates,
  linkBooking,
  edge,
  style,
}: RowProps & { trip: Trip; stop: Stop; day: Day; rates: Rate[]; linkBooking: boolean }) {
  const otherZone = stop.timeZone !== day.timeZone ? stop.timeZone : undefined;
  const booking = linkBooking ? (stop.flight ?? stop.stay) : undefined;
  const map = mapTarget(trip, stop);
  return (
    <li className={`track ${edge} ${ROW} pt-2 pb-3`} style={style}>
      <span className="num text-right text-lg font-bold whitespace-nowrap">
        {stop.time && <time dateTime={`${day.date}T${stop.time}`}>{stop.time}</time>}
      </span>
      <span className="flex justify-center pt-1" aria-hidden>
        <span className="station-dot relative z-[1]" />
      </span>
      <div className="min-w-0">
        <div className="flex items-start gap-2">
          <h3 className="min-w-0 flex-1 text-lg font-bold">{stop.title}</h3>
          {(map || booking) && (
            <span className="-mt-1 flex shrink-0 gap-2">
              {map && <MapLink query={map.query} name={map.name} icon />}
              {booking && (
                <a
                  href={routeHref({ view: "bookings", param: booking })}
                  aria-label={stop.flight ? "フライトの予約詳細" : "ホテルの予約詳細"}
                  title={stop.flight ? "フライトの予約詳細" : "ホテルの予約詳細"}
                  className={`${ICON_ACTION} print:hidden`}
                >
                  {stop.flight ? (
                    <Ticket size={16} aria-hidden />
                  ) : (
                    <BedDouble size={16} aria-hidden />
                  )}
                </a>
              )}
            </span>
          )}
        </div>
        {otherZone && <p className="text-xs text-ink-2">{zoneName(otherZone, day.date)}の時刻</p>}
        {(stop.place?.stay || stop.unconfirmed) && (
          <p className="mt-1 flex flex-wrap items-center gap-2">
            {stop.place?.stay && (
              <span className="inline-flex items-center gap-1 rounded-sm bg-mist px-2 text-xs leading-6 whitespace-nowrap">
                <Clock size={12} aria-hidden className="text-ink-2" />
                所要時間
                <span className="num font-bold">{formatDuration(stop.place.stay)}</span>
              </span>
            )}
            {stop.unconfirmed && <Unconfirmed />}
          </p>
        )}
        {stop.note && <p className="mt-2">{stop.note}</p>}
        {stop.place && <PlaceDetails place={stop.place} rates={rates} />}
      </div>
    </li>
  );
}

function MoveRow({ move, edge, style }: RowProps & { move: Move }) {
  const { icon: Icon, name } = MODES[move.mode];
  const air = move.mode === "flight" ? "track-air" : "";
  return (
    <li className={`track ${air} ${edge} ${ROW} py-1`} style={style}>
      <span aria-hidden />
      <span className="flex justify-center" aria-hidden>
        <span className="relative z-[1] grid size-[26px] place-items-center rounded-full bg-mist text-ink-2 ring-4 ring-paper">
          <Icon size={14} />
        </span>
      </span>
      <p className="min-w-0 self-center text-sm text-ink-2">
        <span className="sr-only">移動: </span>
        {move.label ?? name}
        {move.duration && (
          <span className="num ml-2 inline-block rounded-sm bg-mist px-2 text-xs leading-5 font-bold whitespace-nowrap text-ink">
            {formatDuration(move.duration)}
          </span>
        )}
        {move.unconfirmed && (
          <span className="ml-2">
            <Unconfirmed />
          </span>
        )}
        {move.note && <span className="mt-1 block">{move.note}</span>}
      </p>
    </li>
  );
}

function NowRow({ day, now, edge, style }: RowProps & { day: Day; now: number }) {
  const time = clockIn(day.timeZone, now);
  return (
    <li className={`track now-line ${edge} ${ROW} py-2`} style={style} data-print="hide">
      <span className="num self-center text-right text-sm font-bold text-accent">
        <time>{time}</time>
      </span>
      <span className="flex items-center justify-center" aria-hidden>
        <span className="relative z-[1] size-3 rounded-full bg-accent ring-4 ring-paper" />
      </span>
      <p className="relative z-[1] w-fit bg-paper pr-2 text-sm font-bold text-accent">
        いま<span className="sr-only">（現地時間 {time}）</span>
      </p>
    </li>
  );
}

function PlaceDetails({ place, rates }: { place: Place; rates: Rate[] }) {
  const fee = typeof place.fee === "object" ? withYen(place.fee, rates) : place.fee;
  const facts: [string, string][] = [];
  if (place.hours) facts.push(["営業時間", place.hours]);
  if (fee) facts.push(["料金", fee]);
  if (place.altitude !== undefined)
    facts.push(["標高", `${place.altitude.toLocaleString("ja-JP")}m`]);

  if (
    !place.photo &&
    !place.description &&
    !place.highlights?.length &&
    facts.length === 0 &&
    !place.website &&
    !place.unconfirmed
  )
    return null;
  return (
    <div className="mt-2 flex flex-col gap-2">
      {place.photo && (
        <figure>
          <Photo
            photo={place.photo}
            sizes="(min-width: 768px) 548px, calc(100vw - 116px)"
            className="aspect-[16/9] w-full rounded-lg"
          />
          <figcaption>
            <PhotoCredit id={place.photo.credit} className="mt-1 text-right text-ink-2/70" />
          </figcaption>
        </figure>
      )}
      {place.description && <p>{place.description}</p>}
      {place.highlights && place.highlights.length > 0 && (
        <ul className="flex flex-col gap-1">
          {place.highlights.map((item) => (
            <li key={item} className="flex gap-2">
              <span aria-hidden className="mt-[0.7em] size-[6px] shrink-0 rounded-full bg-accent" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
      {facts.length > 0 && (
        <dl className="grid grid-cols-[repeat(auto-fit,minmax(104px,1fr))] gap-2">
          {facts.map(([term, value]) => (
            <div key={term} className="rounded-md bg-mist px-3 py-1">
              <dt className="text-xs text-ink-2">{term}</dt>
              <dd className="num text-sm font-bold">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {(place.website || place.unconfirmed) && (
        <p className="flex flex-wrap items-center gap-2">
          {place.website && <SiteLink href={place.website} name={place.name} />}
          {place.unconfirmed && (
            <>
              <Unconfirmed />
              <span className="text-xs text-ink-2">出発前に公式情報を確認</span>
            </>
          )}
        </p>
      )}
    </div>
  );
}

function withYen(money: Money, rates: Rate[]) {
  const yen = toYen(money, rates);
  const local = formatMoney(money);
  return yen === undefined || money.currency === "JPY" ? local : `${local}（${formatYen(yen)}）`;
}
