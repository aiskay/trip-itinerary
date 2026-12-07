import { ChevronRight } from "lucide-react";
import { lazy, Suspense, useState } from "react";
import { pointsIn, type MapPoint, type TripGeometry, type Visit } from "../lib/geo";
import { routeHref } from "../lib/route";
import { formatDate } from "../lib/time";
import type { MapArea, Trip } from "../types/trip";
import { VIEW_TITLE } from "./classes";

const TripMap = lazy(() => import("./map/TripMap"));

type Props = { trip: Trip; geometry: TripGeometry; area?: MapArea };

/**
 * 地図: 全行程と、各地（都市）の範囲を切り替えて見る。
 * スマートフォンでは 範囲 → 地図 → 凡例 → 予定の一覧（都市ごとの地図だけ） の順に縦に並べ、
 * PC では左に一覧、右に画面の高さいっぱいの地図を置く。
 */
export function MapView({ trip, geometry, area }: Props) {
  // The bubble belongs to the area it was opened in; switching areas closes it.
  const [selection, setSelection] = useState<{ area?: string; id?: string }>({});
  const selected = selection.area === area?.id ? selection.id : undefined;
  const select = (id: string | undefined) => setSelection({ area: area?.id, id });

  const selectFromList = (id: string) => {
    select(id);
    const map = document.getElementById("trip-map");
    if (map && map.getBoundingClientRect().top < 0) map.scrollIntoView({ block: "start" });
  };

  return (
    <section
      aria-labelledby="map-heading"
      className="grid grid-cols-1 [grid-template-areas:'head'_'tabs'_'map'_'legend'_'list'] lg:h-[calc(100dvh-var(--spacing-bar))] lg:grid-cols-[var(--spacing-panel)_minmax(0,1fr)] lg:grid-rows-[auto_auto_auto_minmax(0,1fr)] lg:[grid-template-areas:'head_map'_'tabs_map'_'legend_map'_'list_map']"
    >
      <header className="px-4 pt-6 [grid-area:head] lg:px-8 lg:pt-8">
        <h2 id="map-heading" className={VIEW_TITLE}>
          地図
        </h2>
        <p className="mt-1 text-sm text-ink-2">
          {area
            ? `${area.name}の予定とルート。地点をタップで詳細を表示。`
            : "全行程のルート。数字の地点をタップで拡大。"}
        </p>
      </header>

      <nav
        aria-label="表示エリア"
        className="sticky top-0 z-20 border-b border-rule bg-paper [grid-area:tabs] lg:static lg:border-0"
      >
        <ul className="flex gap-2 overflow-x-auto px-4 py-2 [scrollbar-width:none] lg:flex-wrap lg:px-8">
          <AreaChip href={routeHref({ view: "map", param: "all" })} current={!area}>
            全行程
          </AreaChip>
          {(trip.mapAreas ?? []).map((a) => (
            <AreaChip
              key={a.id}
              href={routeHref({ view: "map", param: a.id })}
              current={a === area}
            >
              {a.name}
            </AreaChip>
          ))}
        </ul>
      </nav>

      <div id="trip-map" className="scroll-mt-16 [grid-area:map] lg:scroll-mt-0" data-print="hide">
        <Suspense fallback={<div className="h-[56svh] min-h-[320px] bg-mist lg:h-full" />}>
          <TripMap
            trip={trip}
            geometry={geometry}
            frame={area?.bounds}
            selected={selected}
            onSelect={select}
            label={area ? `${area.name}の地図` : "全行程の地図"}
            className="h-[56svh] min-h-[320px] lg:h-full"
          />
        </Suspense>
      </div>

      <Legend />

      {area && (
        <div className="px-4 pb-12 [grid-area:list] lg:overflow-y-auto lg:px-8">
          <AreaPlan
            trip={trip}
            points={pointsIn(geometry, area)}
            selected={selected}
            onSelect={selectFromList}
          />
        </div>
      )}
    </section>
  );
}

function AreaChip({
  href,
  current,
  children,
}: {
  href: string;
  current: boolean;
  children: string;
}) {
  return (
    <li className="shrink-0">
      <a
        href={href}
        aria-current={current ? "page" : undefined}
        className={`hit inline-flex h-8 items-center rounded-full px-3 text-sm font-bold whitespace-nowrap ${
          current ? "bg-ink text-paper" : "bg-mist text-ink hover:bg-mist-2"
        }`}
      >
        {children}
      </a>
    </li>
  );
}

/** Line styles match the timeline: solid on the ground, dotted on foot, dashed in the air. */
function Legend() {
  const line = (dash?: string, width = 3.5) => (
    <svg width="28" height="10" aria-hidden className="shrink-0 text-accent">
      <line
        x1="2"
        y1="5"
        x2="26"
        y2="5"
        stroke="currentColor"
        strokeWidth={width}
        strokeLinecap="round"
        strokeDasharray={dash}
      />
    </svg>
  );
  return (
    <div className="px-4 pt-3 [grid-area:legend] lg:px-8 lg:pt-2" data-print="hide">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
        <li className="inline-flex items-center gap-1">{line()}陸路</li>
        <li className="inline-flex items-center gap-1">{line("0.1 6")}徒歩</li>
        <li className="inline-flex items-center gap-1">{line("6 4", 2)}空路</li>
        <li className="inline-flex items-center gap-1">
          <span
            aria-hidden
            className="size-[14px] rounded-full border-[3px] border-paper bg-ink ring-1 ring-rule"
          />
          ホテル、空港
        </li>
        <li className="inline-flex items-center gap-1">
          <span
            aria-hidden
            className="size-[14px] rounded-full border-[3px] border-accent bg-paper"
          />
          観光地、立ち寄り先
        </li>
        <li className="inline-flex items-center gap-1">
          <span
            aria-hidden
            className="num grid size-[20px] place-items-center rounded-full bg-ink text-xs leading-none font-bold text-paper"
          >
            3
          </span>
          近接する地点の数
        </li>
      </ul>
      <p className="mt-1 text-xs text-ink-2">
        線は区間の両端を直線で結んだもの。実際のルートとは異なる。
      </p>
    </div>
  );
}

/** 各地: the stops inside the area, grouped by day, in itinerary order. */
function AreaPlan({
  trip,
  points,
  selected,
  onSelect,
}: {
  trip: Trip;
  points: MapPoint[];
  selected?: string;
  onSelect: (id: string) => void;
}) {
  const visits = points
    .flatMap((point) => point.visits.map((visit) => ({ point, visit })))
    .sort((a, b) => a.visit.seq - b.visit.seq);
  const byDay = new Map<number, { point: MapPoint; visit: Visit }[]>();
  for (const item of visits)
    byDay.set(item.visit.day, [...(byDay.get(item.visit.day) ?? []), item]);

  return (
    <div className="mt-4">
      {[...byDay].map(([day, items]) => (
        <section key={day} aria-labelledby={`map-day-${day}`} className="mt-4 first:mt-0">
          <h3 id={`map-day-${day}`}>
            <a
              href={routeHref({ view: "plan", param: String(day) })}
              className="flex min-h-tap items-center gap-3 border-b border-rule"
            >
              <span className="num font-bold text-accent">{day}日目</span>
              <span className="num text-sm text-ink-2">{formatDate(trip.days[day - 1].date)}</span>
              <span className="min-w-0 flex-1 truncate font-bold">{trip.days[day - 1].area}</span>
              <ChevronRight size={18} aria-hidden className="shrink-0 text-ink-2" />
              <span className="sr-only">の旅程を開く</span>
            </a>
          </h3>
          <ul className="mt-1">
            {items.map(({ point, visit }) => (
              <li key={visit.seq}>
                <button
                  type="button"
                  onClick={() => onSelect(point.id)}
                  aria-pressed={selected === point.id}
                  className={`flex min-h-tap w-full items-center gap-3 rounded-md px-3 py-1 text-left text-sm ${
                    selected === point.id ? "bg-accent-wash" : "hover:bg-mist"
                  }`}
                >
                  <span
                    aria-hidden
                    className={`size-[12px] shrink-0 rounded-full ${
                      point.kind === "stay" || point.kind === "airport"
                        ? "bg-ink"
                        : "border-[3px] border-accent bg-paper"
                    }`}
                  />
                  <span className="num w-[40px] shrink-0 font-bold">{visit.time}</span>
                  <span className="min-w-0">{visit.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
