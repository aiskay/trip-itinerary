import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { CATEGORY_OF, stopKind } from "../lib/category";
import { routeHref, type View } from "../lib/route";
import {
  clockIn,
  daysBetween,
  formatDate,
  formatRange,
  nextEntryIndex,
  type TripStatus,
} from "../lib/time";
import type { Stop, Trip } from "../types/trip";
import { Photo, PhotoCredit } from "./Photo";
import { EM } from "./kinds";
import { Tile } from "./Tile";
import { ViewNav } from "./ViewNav";

type Props = { trip: Trip; status: TripStatus; now: number };

/** The cover photo settles in once per page load, not every time the plan view comes back. */
let coverShown = false;

/**
 * 表紙: 写真が下へ向かって夜の色に溶け、その暗がりに旅の名前と今日の情報が載る。
 * 旅程の画面だけに出す。
 */
export function Hero({ trip, status, now }: Props) {
  const first = trip.days[0].date;
  const last = trip.days[trip.days.length - 1].date;
  const [settle] = useState(() => {
    const first = !coverShown;
    coverShown = true;
    return first;
  });
  return (
    <div className="lg:mx-auto lg:max-w-[1360px] lg:px-8 lg:pt-6">
      <header className="hero">
        <Photo
          photo={trip.cover}
          priority
          sizes="(min-width: 1360px) 1296px, (min-width: 1024px) calc(100vw - 64px), 100vw"
          className={`hero-photo ${settle ? "cover-settle" : ""}`}
        />
        <div className="hero-top print:hidden">
          <PhotoCredit id={trip.cover.credit} className="credit ml-auto" />
        </div>
        <div className="hero-text">
          {/* Two lines only: the trip's name, then where it goes. */}
          <h1 className={settle ? "cover-title" : undefined}>{trip.title}</h1>
          <p className={`hero-sub ${settle ? "cover-title [animation-delay:120ms]" : ""}`}>
            {trip.region}
          </p>
          <p className="hero-dates">
            <span className="num">{formatRange(first, last)}</span>
            {/* While travelling "Day 2 of 15" already says how long the trip is. */}
            {status.phase !== "during" && (
              <span className="num">{daysBetween(first, last) + 1}日間</span>
            )}
          </p>
        </div>
        {/* A countdown or "today" goes stale on paper. */}
        <section aria-label="今の状況" className="hero-today print:hidden">
          <Today trip={trip} status={status} now={now} />
        </section>
      </header>
    </div>
  );
}

function Today({ trip, status, now }: Props) {
  if (status.phase === "before") {
    const day = trip.days[0];
    const start = day.entries.find((e): e is Stop => e.kind === "stop" && !!e.time)?.time;
    const days = status.daysLeft;
    return (
      <p className="today-head is-count">
        <b lang="en" className="today-en">
          <span className="big num">{days}</span> {days === 1 ? "day" : "days"} to go
        </b>
        {start && (
          <span>
            <span lang="en">Starts</span>
            <br />
            <b className="num">{start}</b>
          </span>
        )}
      </p>
    );
  }
  if (status.phase === "after") {
    const last = trip.days[trip.days.length - 1].date;
    return (
      <p className="today-head">
        <b>{formatDate(last)}に帰国済み</b>
      </p>
    );
  }
  const day = trip.days[status.dayIndex];
  const index = nextEntryIndex(day, now);
  // -1: nothing is left today (or today is a gap in the dates, shown as the day before).
  const next =
    index < 0 ? undefined : day.entries.slice(index).find((e): e is Stop => e.kind === "stop");
  const dayNumber = status.dayIndex + 1;
  const kind = next ? stopKind(trip, next) : undefined;
  return (
    <>
      <p className="today-head">
        <b lang="en" className="today-en">
          Day {dayNumber} <span>of {trip.days.length}</span>
        </b>
        <span className="num">
          {day.area} <time>{clockIn(day.timeZone, now)}</time>
        </span>
      </p>
      {next ? (
        <a
          href={routeHref({ view: "plan", param: String(dayNumber) })}
          className="next"
          data-cat={kind ? CATEGORY_OF[kind] : undefined}
        >
          <Tile kind={kind} size="sm" />
          <span className="next-body">
            <span className="next-label">
              <span lang="en">Next</span>
              {next.time && <time className="num"> {next.time}</time>}
            </span>
            <span className="next-title">{next.title}</span>
          </span>
          <span className="chev" aria-hidden>
            <ChevronRight size={EM} />
          </span>
        </a>
      ) : (
        <p className="next">
          <span className="next-title">本日の予定はすべて終了</span>
        </p>
      )}
    </>
  );
}

/**
 * 上部バー。PC だけに出し、旅の名前と画面の切り替えを並べる。
 * スマートフォンでは下部ナビが切り替えを担い、旅の名前は旅程の表紙にだけ出す。
 */
export function TopBar({ trip, view, planHref }: { trip: Trip; view: View; planHref: string }) {
  return (
    <header
      data-print="hide"
      className="hidden lg:sticky lg:top-0 lg:z-30 lg:block lg:h-bar lg:border-b lg:border-rule lg:bg-paper"
    >
      <div className="lg:mx-auto lg:flex lg:h-full lg:max-w-[1360px] lg:items-center lg:justify-between lg:px-8">
        <a href={planHref} className="hit flex flex-wrap items-baseline gap-x-3">
          <span className="text-lg font-bold">{trip.title}</span>
          <span className="text-sm text-ink-2">{trip.region}</span>
        </a>
        <ViewNav current={view} planHref={planHref} variant="bar" />
      </div>
    </header>
  );
}
