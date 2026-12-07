import { ChevronRight } from "lucide-react";
import { routeHref, type View } from "../lib/route";
import { daysBetween, formatDate, formatRange, nextEntryIndex, type TripStatus } from "../lib/time";
import type { Stop, Trip } from "../types/trip";
import { Photo, PhotoCredit } from "./Photo";
import { ViewNav } from "./ViewNav";

type Props = { trip: Trip; status: TripStatus; now: number };

/**
 * 表紙: 写真を大きく敷き、旅の名前・日程・今の状況を下に重ねる。旅程の画面だけに出す。
 * スマートフォンでは画面幅いっぱい、PC では角を丸めた帯にする。
 */
export function Hero({ trip, status, now }: Props) {
  const first = trip.days[0].date;
  const last = trip.days[trip.days.length - 1].date;
  return (
    <header className="lg:mx-auto lg:max-w-[1360px] lg:px-8 lg:pt-6">
      <div className="scrim relative flex h-[min(50svh,440px)] min-h-[340px] flex-col justify-end overflow-hidden text-on-night lg:h-[380px] lg:min-h-0 lg:rounded-xl print:h-auto print:min-h-0 print:text-ink">
        <Photo
          photo={trip.cover}
          priority
          sizes="(min-width: 1360px) 1296px, (min-width: 1024px) calc(100vw - 64px), 100vw"
          className="absolute inset-0 size-full"
        />
        <PhotoCredit
          id={trip.cover.credit}
          className="absolute right-4 bottom-2 z-[1] text-on-night/60 md:right-8 lg:right-12 lg:bottom-4 print:hidden"
        />
        <div className="relative z-[1] px-4 pb-6 md:px-8 md:pb-8 lg:px-12 lg:pb-12 print:px-0">
          <p className="flex flex-wrap gap-x-3 text-sm font-bold">
            <span>{trip.region}</span>
            <span className="num">{daysBetween(first, last) + 1}日間</span>
          </p>
          <h1 className="mt-1 text-4xl font-bold tracking-wide lg:text-5xl">{trip.title}</h1>
          <p className="num mt-1">{formatRange(first, last)}</p>
          {/* A countdown or "today" line goes stale on paper. */}
          <div className="print:hidden">
            <StatusLine trip={trip} status={status} now={now} />
          </div>
        </div>
      </div>
    </header>
  );
}

function StatusLine({ trip, status, now }: Props) {
  if (status.phase === "before") {
    return <p className="mt-3 text-lg font-bold">出発まであと{status.daysLeft}日</p>;
  }
  if (status.phase === "after") {
    const last = trip.days[trip.days.length - 1].date;
    return <p className="mt-3 text-lg font-bold">{formatDate(last)}に帰国済み</p>;
  }
  const day = trip.days[status.dayIndex];
  const index = nextEntryIndex(day, now);
  const next = day.entries.slice(index).find((e): e is Stop => e.kind === "stop");
  const dayNumber = status.dayIndex + 1;
  return (
    <div className="mt-3">
      <p className="text-lg font-bold">今日は{dayNumber}日目</p>
      {next ? (
        <a
          href={routeHref({ view: "plan", param: String(dayNumber) })}
          className="mt-2 flex min-h-tap max-w-[560px] items-center gap-3 rounded-lg bg-paper px-4 py-2 text-ink"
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
          <span className="text-lg font-bold tracking-wide">{trip.title}</span>
          <span className="text-sm text-ink-2">{trip.region}</span>
        </a>
        <ViewNav current={view} planHref={planHref} variant="bar" />
      </div>
    </header>
  );
}
