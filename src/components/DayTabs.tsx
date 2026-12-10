import { ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import { useMedia } from "../lib/media";
import { centerIn, useStripScroll } from "../lib/strip";
import { formatDate, shortDate } from "../lib/time";
import type { Day } from "../types/trip";
import { EM } from "./kinds";

type Props = {
  days: Day[];
  /** 1-based. */
  selected: number;
  /** 1-based, or undefined outside the trip. */
  today?: number;
  onSelect: (day: number) => void;
};

/**
 * 日付のタブ。スマートフォンとタブレットでは横に流れる帯で、上に固定し、両端に前後の日のボタンを置く。
 * 選んだ日は帯の中央に寄せる。PC では左の列に縦に並べ、地名も添える。
 * WAI-ARIA Tabs: 矢印キーで移動し、フォーカスした日をそのまま表示する。
 */
export function DayTabs({ days, selected, today, onSelect }: Props) {
  const wide = useMedia("(min-width: 1024px)");
  const listRef = useRef<HTMLDivElement>(null);
  useStripScroll(listRef, [wide]);

  // Bring the chosen day to the middle of the strip (the strip scrolls, the page does not).
  // Only a change of day glides; opening the page jumps there (nothing moves on its own).
  const placed = useRef(false);
  useEffect(() => {
    if (!wide) centerIn(listRef.current, '[aria-selected="true"]', placed.current);
    placed.current = true;
  }, [selected, wide]);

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

  const tabs = days.map((day, i) => {
    const n = i + 1;
    const { md, wd } = shortDate(day.date);
    const isToday = n === today;
    return (
      <button
        key={day.date}
        type="button"
        id={`day-tab-${n}`}
        data-date={day.date}
        role="tab"
        aria-selected={n === selected}
        aria-controls="day-panel"
        tabIndex={n === selected ? 0 : -1}
        onClick={() => onSelect(n)}
        className={`day ${n === selected ? "is-sel" : ""}`}
      >
        <span lang="en" className="day-n">
          Day {n}
        </span>
        <span className="day-d">
          {isToday && !wide ? (
            <>
              <span lang="en" className="today">
                Today
              </span>
              <span className="sr-only">{formatDate(day.date)}</span>
            </>
          ) : (
            <span className="num">
              {md} {wd}
            </span>
          )}
          {isToday && wide && (
            <span lang="en" className="today">
              Today
            </span>
          )}
        </span>
        {wide && <span className="day-area">{day.area}</span>}
      </button>
    );
  });

  if (wide) {
    return (
      <div
        ref={listRef}
        role="tablist"
        aria-label="日付"
        aria-orientation="vertical"
        onKeyDown={move}
        data-print="hide"
        className="day-list"
      >
        {tabs}
      </div>
    );
  }

  return (
    <nav aria-label="日付の切り替え" data-print="hide" className="days">
      <button
        type="button"
        aria-label="前の日"
        title="前の日"
        disabled={selected <= 1}
        onClick={() => onSelect(selected - 1)}
        className="day-step"
      >
        <ChevronLeft size={EM} aria-hidden />
      </button>
      <div ref={listRef} role="tablist" aria-label="日付" onKeyDown={move} className="day-scroll">
        {tabs}
      </div>
      <button
        type="button"
        aria-label="次の日"
        title="次の日"
        disabled={selected >= days.length}
        onClick={() => onSelect(selected + 1)}
        className="day-step"
      >
        <ChevronRight size={EM} aria-hidden />
      </button>
    </nav>
  );
}
