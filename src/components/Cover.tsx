import { ChevronRight } from "lucide-react";
import { useState } from "react";
import { routeHref, type View } from "../lib/route";
import { daysBetween, formatDate, formatRange, nextEntryIndex, type TripStatus } from "../lib/time";
import type { Stop, Trip } from "../types/trip";
import { Photo, PhotoCredit } from "./Photo";
import { ViewNav } from "./ViewNav";

type Props = { trip: Trip; status: TripStatus; now: number };

/** The cover photo settles in once per page load, not every time the plan view comes back. */
let coverShown = false;

/**
 * 表紙: 大きなチケット。上は写真に旅の名前を重ね、切り取り線の下の半券に日程と今の状況を書く。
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
    <header className="px-3 pt-3 md:px-6 md:pt-6 lg:mx-auto lg:max-w-[1360px] lg:px-8">
      <div className="rounded-xl bg-paper print:bg-transparent">
        <div className="scrim relative flex h-[min(42svh,380px)] min-h-[280px] flex-col justify-end overflow-hidden rounded-t-xl text-on-night lg:h-[340px] print:h-auto print:min-h-0 print:text-ink">
          <Photo
            photo={trip.cover}
            priority
            sizes="(min-width: 1360px) 1296px, (min-width: 1024px) calc(100vw - 64px), 100vw"
            className={`absolute inset-0 size-full ${settle ? "cover-settle" : ""}`}
          />
          <PhotoCredit
            id={trip.cover.credit}
            className="absolute top-2 right-4 z-[1] text-on-night/70 md:right-8 lg:top-4 lg:right-12 print:hidden"
          />
          <div className="relative z-[1] px-4 pb-4 md:px-8 md:pb-6 lg:px-12 lg:pb-8 print:px-0">
            <p className={`text-sm font-bold ${settle ? "cover-title" : ""}`}>{trip.region}</p>
            <h1
              className={`mt-1 text-3xl font-bold lg:text-4xl ${settle ? "cover-title [animation-delay:120ms]" : ""}`}
            >
              {trip.title}
            </h1>
          </div>
        </div>
        <div
          aria-hidden
          className="perforation mx-4 [--inset:16px] md:mx-8 md:[--inset:32px] lg:mx-12 lg:[--inset:48px] print:hidden"
        />
        <div className="px-4 pt-3 pb-4 md:px-8 lg:flex lg:items-end lg:justify-between lg:gap-8 lg:px-12 lg:pb-6 print:px-0">
          <dl className="grid grid-cols-[1fr_1fr_auto] gap-x-3 lg:flex lg:gap-x-12">
            <div>
              <dt className="text-xs text-ink-2">出発</dt>
              <dd className="num font-bold">{formatDate(first)}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-2">帰国</dt>
              <dd className="num font-bold">{formatDate(last)}</dd>
            </div>
            <div className="text-right lg:text-left">
              <dt className="text-xs text-ink-2">日数</dt>
              <dd className="num font-bold">{daysBetween(first, last) + 1}日間</dd>
            </div>
          </dl>
          <p className="sr-only">{formatRange(first, last)}</p>
          {/* A countdown or "today" line goes stale on paper. */}
          <div className="mt-3 lg:mt-0 print:hidden">
            <StatusLine trip={trip} status={status} now={now} />
          </div>
        </div>
      </div>
    </header>
  );
}

function StatusLine({ trip, status, now }: Props) {
  if (status.phase === "before") {
    return (
      <p className="flex items-baseline gap-1 border-t border-rule pt-3 font-bold lg:border-0 lg:pt-0">
        出発まであと
        <span className="num text-3xl leading-none">{status.daysLeft}</span>日
      </p>
    );
  }
  if (status.phase === "after") {
    const last = trip.days[trip.days.length - 1].date;
    return (
      <p className="border-t border-rule pt-3 font-bold lg:border-0 lg:pt-0">
        {formatDate(last)}に帰国済み
      </p>
    );
  }
  const day = trip.days[status.dayIndex];
  const index = nextEntryIndex(day, now);
  const next = day.entries.slice(index).find((e): e is Stop => e.kind === "stop");
  const dayNumber = status.dayIndex + 1;
  return (
    <div className="border-t border-rule pt-3 lg:border-0 lg:pt-0">
      <p className="font-bold">今日は{dayNumber}日目</p>
      {next ? (
        <a
          href={routeHref({ view: "plan", param: String(dayNumber) })}
          className="mt-2 flex min-h-tap max-w-[560px] items-center gap-3 rounded-lg bg-accent-wash px-4 py-2 text-ink"
        >
          <span className="shrink-0 text-xs font-bold text-accent">次の予定</span>
          <span className="min-w-0 flex-1">
            {next.time && <time className="num mr-2 font-bold">{next.time}</time>}
            <span className="font-bold">{next.title}</span>
          </span>
          <ChevronRight size={20} aria-hidden className="shrink-0 text-ink-2" />
        </a>
      ) : (
        <p className="mt-1">本日の予定はすべて終了</p>
      )}
    </div>
  );
}

/**
 * 上部バー。PC では常に出し、旅の名前と画面の切り替えを並べる。
 * スマートフォンでは表紙のない画面（地図・予約・情報）で旅の名前だけを出す。
 */
export function TopBar({ trip, view, planHref }: { trip: Trip; view: View; planHref: string }) {
  return (
    <header
      data-print="hide"
      className={`${view === "plan" ? "hidden" : "block"} px-4 pt-6 lg:sticky lg:top-0 lg:z-30 lg:block lg:h-bar lg:border-b lg:border-rule lg:bg-paper lg:px-0 lg:pt-0`}
    >
      <div className="lg:mx-auto lg:flex lg:h-full lg:max-w-[1360px] lg:items-center lg:justify-between lg:px-8">
        <a href={planHref} className="flex flex-wrap items-baseline gap-x-3">
          <span className="text-lg font-bold">{trip.title}</span>
          <span className="text-sm text-ink-2">{trip.region}</span>
        </a>
        <ViewNav current={view} planHref={planHref} variant="bar" />
      </div>
    </header>
  );
}
