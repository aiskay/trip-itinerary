import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { useMedia } from "../lib/media";
import { stampColors } from "../lib/stamps";
import { formatDate, shortDate } from "../lib/time";
import type { Country, Day } from "../types/trip";

type Props = {
  days: Day[];
  countries?: Record<string, Country>;
  /** 1-based. */
  selected: number;
  /** 1-based, or undefined outside the trip. */
  today?: number;
  onSelect: (day: number) => void;
};

/**
 * 日付の路線図。1 日が 1 つの駅で、旅全体が 1 本の線になる。
 * スマートフォンとタブレットでは、線を段ごとに U ターンさせて折り返し、全日程を一度に見せる。
 * 路線図が画面の外に出たら、上に細い帯（前日・翌日・今の日）を出す。PC では左列に縦に通す。
 * WAI-ARIA Tabs: 矢印キーで移動し、フォーカスした日をそのまま表示する。
 */
export function DayTabs({ days, countries, selected, today, onSelect }: Props) {
  const wide = useMedia("(min-width: 1024px)");
  const tablet = useMedia("(min-width: 768px)");
  const listRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const away = useScrolledPast(listRef, barRef, !wide);
  const colors = stampColors(days, countries);

  const move = (event: KeyboardEvent) => {
    const keys: Record<string, number> = {
      ArrowRight: selected + 1,
      ArrowDown: selected + 1,
      ArrowLeft: selected - 1,
      ArrowUp: selected - 1,
      Home: 1,
      End: days.length,
    };
    const target = keys[event.key];
    if (target === undefined) return;
    event.preventDefault();
    const next = Math.min(Math.max(target, 1), days.length);
    onSelect(next);
    listRef.current?.querySelector<HTMLElement>(`#day-tab-${next}`)?.focus();
  };

  const tab = (day: Day, i: number) => (
    <Station
      key={day.date}
      day={day}
      n={i + 1}
      selected={i + 1 === selected}
      today={i + 1 === today}
      color={colors[i]}
      edge={`${i === 0 ? "is-first" : ""} ${i === days.length - 1 ? "is-last" : ""}`}
      onSelect={onSelect}
    />
  );

  if (wide) {
    return (
      <div data-print="hide">
        <div
          ref={listRef}
          role="tablist"
          aria-label="日付"
          onKeyDown={move}
          className="flex flex-col"
        >
          {days.map(tab)}
        </div>
      </div>
    );
  }

  // Boustrophedon: odd rows run right to left, so the line turns at the end of each row.
  // The DOM order stays 1, 2, 3… for screen readers and the arrow keys.
  const cols = tablet ? 8 : 5;
  const rows: Day[][] = [];
  for (let i = 0; i < days.length; i += cols) rows.push(days.slice(i, i + cols));

  return (
    <div data-print="hide">
      <div
        ref={listRef}
        role="tablist"
        aria-label="日付"
        onKeyDown={move}
        className="px-2 pt-2 pb-3 md:mx-auto md:max-w-measure md:px-0"
      >
        {rows.map((row, r) => (
          <div
            key={row[0].date}
            role="presentation"
            className={`route-row ${r % 2 === 1 ? "is-reversed" : ""}`}
            style={{ "--cols": cols, "--count": row.length } as CSSProperties}
          >
            <span aria-hidden className="route-line" />
            {r < rows.length - 1 && <span aria-hidden className="route-turn" />}
            {row.map((day, c) => tab(day, r * cols + c))}
          </div>
        ))}
      </div>
      <DayBar
        ref={barRef}
        day={days[selected - 1]}
        n={selected}
        color={colors[selected - 1]}
        total={days.length}
        visible={away}
        onSelect={onSelect}
        onShowAll={() => {
          const list = listRef.current;
          list?.scrollIntoView({
            block: "start",
            behavior: prefersReducedMotion() ? "auto" : "smooth",
          });
          list
            ?.querySelector<HTMLElement>('[aria-selected="true"]')
            ?.focus({ preventScroll: true });
        }}
      />
    </div>
  );
}

function Station({
  day,
  n,
  selected,
  today,
  color,
  edge,
  onSelect,
}: {
  day: Day;
  n: number;
  selected: boolean;
  today: boolean;
  /** Ink of the day's stamp: the country's colour. */
  color: string;
  edge: string;
  onSelect: (day: number) => void;
}) {
  const { md, wd } = shortDate(day.date);
  return (
    <button
      id={`day-tab-${n}`}
      data-date={day.date}
      type="button"
      role="tab"
      aria-selected={selected}
      aria-controls="day-panel"
      tabIndex={selected ? 0 : -1}
      onClick={() => onSelect(n)}
      className={`route-station line-v ${edge} group flex flex-col items-center pt-2 text-xs leading-[1.4] lg:w-full lg:flex-row lg:gap-4 lg:py-2 lg:text-left`}
    >
      <span
        style={{ "--country": color } as CSSProperties}
        className={`country-ink num relative z-[1] grid size-[28px] shrink-0 place-items-center rounded-full border-2 text-sm font-bold ring-4 ring-ground lg:size-[32px] ${
          selected
            ? "station-pop border-(--country-ink) bg-(--country-ink) text-paper"
            : "station-ring bg-paper text-ink group-hover:bg-mist"
        }`}
      >
        {n}
      </span>
      <span className="mt-1 flex max-w-full flex-col items-center lg:mt-0 lg:min-w-0 lg:items-start">
        {today ? (
          <span className="font-bold text-accent">今日</span>
        ) : (
          <>
            <span className="num whitespace-nowrap text-ink-2 lg:hidden">
              {md} {wd}
            </span>
            <span className="num hidden text-sm text-ink-2 lg:inline">{formatDate(day.date)}</span>
          </>
        )}
        <span
          className={`max-w-full truncate px-1 font-bold lg:px-0 lg:text-base ${
            selected ? "text-ink" : "text-ink-2"
          }`}
        >
          {day.area}
        </span>
      </span>
    </button>
  );
}

/** 路線図が見えなくなったときの帯。前日・翌日に移り、真ん中を押すと路線図に戻る。 */
function DayBar({
  ref,
  day,
  n,
  color,
  total,
  visible,
  onSelect,
  onShowAll,
}: {
  ref: RefObject<HTMLDivElement | null>;
  day: Day;
  n: number;
  color: string;
  total: number;
  visible: boolean;
  onSelect: (day: number) => void;
  onShowAll: () => void;
}) {
  const { md, wd } = shortDate(day.date);
  const step =
    "grid size-tap shrink-0 place-items-center rounded-full text-ink hover:bg-mist disabled:text-ink-3";
  return (
    <div
      ref={ref}
      inert={!visible}
      className={`fixed inset-x-0 top-0 z-20 h-day-bar border-b border-rule bg-paper transition-transform duration-200 motion-reduce:transition-none ${
        visible ? "translate-y-0" : "-translate-y-full"
      }`}
    >
      <div className="mx-auto flex h-full max-w-measure items-center gap-1 px-2">
        <button
          type="button"
          aria-label="前の日"
          disabled={n === 1}
          onClick={() => onSelect(n - 1)}
          className={step}
        >
          <ChevronLeft size={22} aria-hidden />
        </button>
        <button
          type="button"
          onClick={onShowAll}
          className="flex min-h-tap min-w-0 flex-1 items-center justify-center gap-2 rounded-full hover:bg-mist"
        >
          {/* 切符と半券: 何日目かを国の色の券に、全日数を半券に載せる。 */}
          <span
            style={{ "--country": color } as CSSProperties}
            className="country-ink flex shrink-0 overflow-hidden rounded-full border border-(--country-ink) text-xs leading-[22px] whitespace-nowrap"
          >
            <span className="bg-(--country-ink) px-2 font-bold text-paper">
              <span className="num">{n}</span>日目
            </span>
            <span className="px-2 text-ink-2">
              全<span className="num">{total}</span>日
            </span>
          </span>
          <span className="num text-sm whitespace-nowrap text-ink-2">
            {md} {wd}
          </span>
          <span className="truncate font-bold">{day.area}</span>
          <span className="sr-only">。日付の一覧を表示</span>
        </button>
        <button
          type="button"
          aria-label="次の日"
          disabled={n === total}
          onClick={() => onSelect(n + 1)}
          className={step}
        >
          <ChevronRight size={22} aria-hidden />
        </button>
      </div>
    </div>
  );
}

/**
 * True once the element has scrolled up behind `cover`, the bar fixed at the top. The part
 * under the bar is hidden by it, so the bar stays when a day's top is lined up just below it.
 */
function useScrolledPast(
  ref: RefObject<HTMLElement | null>,
  cover: RefObject<HTMLElement | null>,
  enabled: boolean,
) {
  const [past, setPast] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) {
      setPast(false);
      return;
    }
    // 1px of slack for the fractional position the day's top lands on.
    const inset = (cover.current?.offsetHeight ?? 0) + 1;
    const observer = new IntersectionObserver(
      ([entry]) =>
        setPast(
          !entry.isIntersecting && entry.boundingClientRect.bottom <= (entry.rootBounds?.top ?? 0),
        ),
      { rootMargin: `-${inset}px 0px 0px 0px` },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, cover, enabled]);
  return past;
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
