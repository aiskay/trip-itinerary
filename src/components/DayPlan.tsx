import { BedDouble, BookOpen, Clock, Map as MapIcon, Mountain, Ticket } from "lucide-react";
import type { CSSProperties, Ref } from "react";
import { formatWithYen } from "../lib/money";
import { routeHref } from "../lib/route";
import { stampColors, stampTilt } from "../lib/stamps";
import {
  clockIn,
  differenceFromHome,
  elapsedMinutes,
  formatDate,
  formatDuration,
  nextEntryIndex,
  offsetLabel,
  zoneName,
} from "../lib/time";
import type { Day, Entry, Move, Place, Rate, Stop, Trip } from "../types/trip";
import { ACTION, ICON_ACTION } from "./classes";
import { MapLink, SiteLink, Unconfirmed } from "./Marks";
import { MODES } from "./modes";
import { FlagMark } from "./Flag";
import { Photo, PhotoCredit } from "./Photo";

/** Two columns shared by tickets, legs and the "いま" mark: stub (time) | body. */
const COLS = "grid grid-cols-[var(--spacing-stub)_minmax(0,1fr)]";

type Props = {
  trip: Trip;
  day: Day;
  number: number;
  now: number;
  /** Panel id/label wiring for the day tabs; omitted when printing every day. */
  tabbed?: boolean;
  /** Link to this day's area on the map page. */
  mapHref?: string;
  ref?: Ref<HTMLElement>;
};

type Row = { kind: "entry"; entry: Entry; index: number } | { kind: "now" };

/**
 * 1 日の旅程。見出しの横にその日の国のスタンプを押し、予定は 1 枚ずつのチケット、
 * 移動はチケットの間の点線と乗り物の札で示す。
 */
export function DayPlan({ trip, day, number, now, tabbed = false, mapHref, ref }: Props) {
  const nextIndex = nextEntryIndex(day, now);
  const diff = differenceFromHome(day.timeZone, trip.homeTimeZone, day.date);
  const rates = trip.budget?.rates ?? [];
  const headingId = `day-${number}-heading`;
  const color = stampColors(trip.days, trip.countries)[number - 1];
  const country = day.country ? trip.countries?.[day.country] : undefined;

  const arriving = overnightFlight(trip, day);
  const rows: Row[] = [];
  day.entries.forEach((entry, index) => {
    if (index === nextIndex) rows.push({ kind: "now" });
    rows.push({ kind: "entry", entry, index });
  });
  if (nextIndex === day.entries.length) rows.push({ kind: "now" });

  return (
    <section
      ref={ref}
      id={tabbed ? "day-panel" : undefined}
      role={tabbed ? "tabpanel" : undefined}
      aria-labelledby={tabbed ? `day-tab-${number}` : headingId}
      data-print="day"
      style={{ "--country": color } as CSSProperties}
      className="country-ink px-4 pt-6 pb-12 md:mx-auto md:max-w-measure md:px-0 lg:mx-0 lg:pt-0"
    >
      <header className="day-head mb-4 rounded-xl p-4 md:p-6">
        <div className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <p aria-hidden className="num flex flex-wrap items-center gap-x-3 text-sm font-bold">
              <span>{number}日目</span>
              <span className="text-ink-2">{formatDate(day.date)}</span>
            </p>
            <h2 id={tabbed ? undefined : headingId} className="mt-1 text-2xl font-bold">
              <span className="sr-only">
                {number}日目 {formatDate(day.date)}{" "}
              </span>
              {day.area}
            </h2>
            {day.country && (
              <p className="mt-2 flex items-center gap-2 text-sm font-bold">
                {country?.emblem ? (
                  // Decorative: the name next to it says the same.
                  <img
                    src={country.emblem}
                    alt=""
                    width={28}
                    height={28}
                    className="size-[28px] shrink-0 [print-color-adjust:exact]"
                  />
                ) : (
                  country?.flag && <FlagMark flag={country.flag} />
                )}
                {day.country}
              </p>
            )}
          </div>
          <Stamp key={number} day={day} number={number} />
        </div>
        {day.summary && <p className="mt-3">{day.summary}</p>}
        <ul className="mt-3 flex flex-wrap items-center gap-2 text-xs">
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
          {mapHref && (
            <li className="xl:hidden print:hidden">
              <a href={mapHref} className={ACTION}>
                <MapIcon size={14} aria-hidden className="text-ink-2" />
                この日の地図
              </a>
            </li>
          )}
        </ul>
      </header>

      {/* Re-mounted per day so the tickets rise in again when another day is opened. */}
      <ol key={number} className="rise flex flex-col">
        {arriving && <MoveRow move={arriving} />}
        {rows.map((row) => {
          if (row.kind === "now") return <NowRow key="now" day={day} now={now} />;
          const { entry, index } = row;
          return entry.kind === "stop" ? (
            <StopRow
              key={index}
              trip={trip}
              stop={entry}
              day={day}
              rates={rates}
              linkBooking={isFirstMention(day, index)}
            />
          ) : (
            <MoveRow key={index} move={entry} />
          );
        })}
      </ol>
      <p className="mt-4 text-xs text-ink-2">
        時刻はすべて現地時間。時間帯が異なる予定には時間帯名を併記。
      </p>
    </section>
  );
}

/**
 * その日のスタンプ。国名（機内泊の日は地域名）、日付、何日目かを入れる。国ごとに同じインクの色。
 * 見出しと同じことを伝える飾りなので、読み上げには出さない。日を開くたびに押し直す（key で作り直す）。
 */
function Stamp({ day, number }: { day: Day; number: number }) {
  const [, month, date] = day.date.split("-").map(Number);
  const style = { "--tilt": `${stampTilt(number)}deg` } as CSSProperties;
  return (
    <span aria-hidden className="stamp" style={style}>
      <span className="stamp-label">{day.country ?? day.area}</span>
      <span className="num text-xl leading-none font-bold">
        {month}/{date}
      </span>
      <span className="text-xs leading-none">{number}日目</span>
    </span>
  );
}

/** A flight, stay or reservation is linked once per day: on its first stop, not again on arrival. */
function isFirstMention(day: Day, index: number) {
  const ref = (e: Entry) => (e.kind === "stop" ? (e.flight ?? e.stay ?? e.reservation) : undefined);
  const id = ref(day.entries[index]);
  return id !== undefined && day.entries.findIndex((e) => ref(e) === id) === index;
}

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
}: {
  trip: Trip;
  stop: Stop;
  day: Day;
  rates: Rate[];
  linkBooking: boolean;
}) {
  const otherZone = stop.timeZone !== day.timeZone ? stop.timeZone : undefined;
  const booking = linkBooking ? (stop.flight ?? stop.stay ?? stop.reservation) : undefined;
  const bookingLabel = stop.flight
    ? "フライトの予約詳細"
    : stop.stay
      ? "ホテルの予約詳細"
      : "予約詳細";
  const map = mapTarget(trip, stop);
  return (
    <li className={`ticket ${COLS} my-1 rounded-lg bg-paper`}>
      <span className="rounded-l-lg bg-mist px-1 pt-4 text-center">
        {stop.time && (
          <time
            dateTime={`${day.date}T${stop.time}`}
            className="num text-lg leading-none font-bold tracking-tight text-ink [font-stretch:110%]"
          >
            {stop.time}
          </time>
        )}
      </span>
      <div className="ticket-body min-w-0 px-4 pt-3 pb-4">
        <div className="flex items-start gap-2">
          <h3 className="min-w-0 flex-1 text-lg font-bold">{stop.title}</h3>
          {(map || booking) && (
            <span className="flex shrink-0 gap-2">
              {map && <MapLink query={map.query} name={map.name} icon />}
              {booking && (
                <a
                  href={routeHref({ view: "bookings", param: booking })}
                  aria-label={bookingLabel}
                  title={bookingLabel}
                  className={`${ICON_ACTION} print:hidden`}
                >
                  {stop.stay ? (
                    <BedDouble size={16} aria-hidden />
                  ) : (
                    <Ticket size={16} aria-hidden />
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
        {stop.guide && (
          <p className="mt-2">
            <a
              href={routeHref({ view: "guide", param: stop.guide })}
              className={`${ACTION} print:hidden`}
            >
              <BookOpen size={14} aria-hidden className="text-ink-2" />
              ガイドを読む
            </a>
          </p>
        )}
      </div>
    </li>
  );
}

/**
 * 前の日に出発してこの日に着く便。到着の予定の前に、飛行機の区間を続きとして引く。
 * 出発の日付と空港は便のデータから作るので、旅程データに書き足さなくてよい。
 */
function overnightFlight(trip: Trip, day: Day): Move | undefined {
  const first = day.entries[0];
  if (first?.kind !== "stop" || !first.flight) return undefined;
  const flight = trip.flights.find((f) => f.id === first.flight);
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

/** チケットとチケットの間: 点線（飛行機は破線）と乗り物の札。 */
function MoveRow({ move }: { move: Move }) {
  const { icon: Icon, name } = MODES[move.mode];
  return (
    <li className={`leg ${move.mode === "flight" ? "leg-air" : ""} ${COLS} items-center`}>
      <span className="flex justify-center py-1" aria-hidden>
        <span className="relative z-[1] grid size-[28px] place-items-center rounded-full bg-paper text-ink-2">
          <Icon size={14} />
        </span>
      </span>
      <p className="min-w-0 py-2 text-sm text-ink-2">
        <span className="sr-only">移動: </span>
        {move.label ?? name}
        {move.duration && (
          <span className="num ml-2 inline-block rounded-sm bg-paper px-2 text-xs leading-5 font-bold whitespace-nowrap text-ink">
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

/** いま: 次の予定の手前に、旅の色の線を引く。 */
function NowRow({ day, now }: { day: Day; now: number }) {
  const time = clockIn(day.timeZone, now);
  return (
    <li className={`${COLS} items-center py-1`} data-print="hide">
      <span className="num text-center text-sm font-bold text-accent">
        <time>{time}</time>
      </span>
      <p className="flex items-center gap-2 text-sm font-bold text-accent">
        いま<span className="sr-only">（現地時間 {time}）</span>
        <span aria-hidden className="now-dot relative size-[8px] shrink-0 rounded-full bg-accent" />
        <span aria-hidden className="-ml-2 h-[2px] flex-1 rounded-full bg-accent" />
      </p>
    </li>
  );
}

function PlaceDetails({ place, rates }: { place: Place; rates: Rate[] }) {
  const fee = typeof place.fee === "object" ? formatWithYen(place.fee, rates) : place.fee;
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
            sizes="(min-width: 768px) 544px, calc(100vw - 112px)"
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
              <span aria-hidden className="mt-[0.7em] size-[6px] shrink-0 rounded-full bg-ink-2" />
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
