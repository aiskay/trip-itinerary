import { ArrowRight, ListOrdered, Route as RouteIcon } from "lucide-react";
import {
  lazy,
  Suspense,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  contains,
  dayStops,
  routeAreas,
  legKey,
  legSummary,
  pointName,
  routeLegs,
  type RouteLeg,
  type TripGeometry,
} from "../lib/geo";
import { useMedia } from "../lib/media";
import { replaceRoute, routeHref, type Route } from "../lib/route";
import { centerIn, useStripScroll } from "../lib/strip";
import { formatDate, formatDuration, shortDate } from "../lib/time";
import type { LngLat, MapArea, TransportMode, Trip } from "../types/trip";
import { EM } from "./kinds";
import { MODES } from "./modes";
import { Photo } from "./Photo";
import "./map/map.css";
import { Tile } from "./Tile";

const TripMap = lazy(() => import("./map/TripMap"));

type Props = {
  trip: Trip;
  geometry: TripGeometry;
  /** The map area that frames each day (index = day − 1). */
  dayAreas: (MapArea | undefined)[];
  /** The box each day's map is framed on (geo.ts dayFrame; index = day − 1). */
  dayFrames: ([LngLat, LngLat] | undefined)[];
  /** From the URL: #map/<param>/<sub>. */
  param?: string;
  sub?: string;
  /** Day the day view opens on when the URL names none: today during the trip, else the day last read. */
  defaultDay: number;
  /** 1-based, during the trip. */
  today?: number;
};

/**
 * 地図: 画面いっぱいの地図と、下から引き上げるシート（PC では左に浮いたパネル）。
 * シートで 2 つの見方を切り替える。
 * - 旅のルート（#map/all、#map/<地域>）: 飛行機と列車などの大きな移動を、旅全体の番号で。
 * - 日ごとの予定（#map/<地域>/<日>）: その日に訪れる地点を、訪れる順の番号で。
 */
export function MapView({
  trip,
  geometry,
  dayAreas,
  dayFrames,
  param,
  sub,
  defaultDay,
  today,
}: Props) {
  const areas = trip.mapAreas ?? [];
  const regions = routeAreas(geometry, areas);
  const area = param && param !== "all" ? areas.find((a) => a.id === param) : undefined;
  const asked = Number(sub);
  const days = trip.days.length;
  const valid = (n: number) => Number.isInteger(n) && n >= 1 && n <= days;

  // Which view: a day in the URL opens the day view; an area that is not a region (クスコ),
  // its day; no area at all, today's day during the trip. Everything else is the route.
  let day: number | undefined;
  if (valid(asked)) day = asked;
  else if (area && !regions.includes(area)) {
    const inArea = (n: number) => dayAreas[n - 1] === area;
    day = inArea(defaultDay)
      ? defaultDay
      : trip.days.findIndex((_, i) => inArea(i + 1)) + 1 || undefined;
  } else if (!param && today) day = today;
  const mode = day ? "day" : "route";

  const dayRoute = (n: number) =>
    ({ view: "map", param: dayAreas[n - 1]?.id ?? "all", sub: String(n) }) as const;
  const dayHref = (n: number) => routeHref(dayRoute(n));
  const routeFrame = mode === "route" && area ? area : undefined;
  const frame = day ? dayFrames[day - 1] : routeFrame?.bounds;

  // The bubble belongs to the view it was opened in; switching views closes it.
  const viewKey = `${mode}/${day ?? routeFrame?.id ?? "all"}`;
  const [selection, setSelection] = useState<{ view: string; id?: string }>({ view: viewKey });
  const selected = selection.view === viewKey ? selection.id : undefined;
  const select = (id: string | undefined) => setSelection({ view: viewKey, id });

  // A link to the view already shown leaves the hash as it is, so nothing would happen. Pressing it
  // instead brings the view back to how it opened: its frame, with the bubble closed.
  const [refit, setRefit] = useState(0);
  const reframe = () => {
    select(undefined);
    setRefit((n) => n + 1);
  };
  const again = (current: boolean) => (event: MouseEvent) => {
    if (!current) return;
    event.preventDefault();
    reframe();
  };

  const wide = useMedia("(min-width: 1024px)");
  const sheet = useSheet();
  const selectFromList = (id: string) => {
    select(id);
    if (!wide && sheet.state === "full") sheet.set("half");
  };

  return (
    <section
      aria-label="地図"
      className="map-screen"
      data-print="hide"
      style={{ "--sheet-h": `${sheet.height}px` } as CSSProperties}
    >
      <Suspense fallback={<div className="map-canvas bg-mist" />}>
        <TripMap
          trip={trip}
          geometry={geometry}
          mode={mode}
          day={day}
          frame={frame}
          refit={refit}
          selected={selected}
          onSelect={select}
          inset={wide ? { left: 448 } : { bottom: sheet.inset }}
          label={
            day ? `${day}日目の地図` : routeFrame ? `${routeFrame.name}の地図` : "全行程の地図"
          }
          className="map-canvas"
        />
      </Suspense>
      {trip.sample && (
        <p className="map-sample">
          サンプル<span className="sr-only">。ホテルと料金は架空。</span>
        </p>
      )}

      <div
        className="map-sheet"
        data-state={sheet.state}
        data-dragging={sheet.dragging || undefined}
      >
        <button
          type="button"
          className="sheet-grab hit"
          aria-expanded={sheet.state === "full"}
          aria-label={sheet.state === "full" ? "一覧を縮める" : "一覧を広げる"}
          {...sheet.handlers}
        >
          <span aria-hidden className="grab" />
        </button>
        <nav aria-label="地図の見方" className="seg">
          <a
            href={routeHref({ view: "map", param: "all" })}
            aria-current={mode === "route" ? "page" : undefined}
            className={mode === "route" ? "on" : undefined}
            onClick={again(mode === "route" && !routeFrame)}
          >
            <RouteIcon size={EM} aria-hidden />
            <span lang="en">Route</span>
          </a>
          <a
            href={dayHref(day ?? defaultDay)}
            aria-current={mode === "day" ? "page" : undefined}
            className={mode === "day" ? "on" : undefined}
            onClick={again(mode === "day")}
          >
            <ListOrdered size={EM} aria-hidden />
            <span lang="en">Daily</span>
          </a>
        </nav>

        <div className="map-sheet-body">
          {mode === "route" ? (
            <RouteSheet
              trip={trip}
              geometry={geometry}
              regions={regions}
              area={routeFrame}
              again={again}
              selected={selected}
              onSelect={selectFromList}
            />
          ) : (
            <DaySheet
              trip={trip}
              geometry={geometry}
              day={day!}
              today={today}
              routeOf={dayRoute}
              reframe={reframe}
              selected={selected}
              onSelect={selectFromList}
            />
          )}
        </div>
      </div>
    </section>
  );
}

/** 旅のルート: 地域のピルと、移動の一覧（出発する日ごとにまとめる）。 */
function RouteSheet({
  trip,
  geometry,
  regions,
  area,
  again,
  selected,
  onSelect,
}: {
  trip: Trip;
  geometry: TripGeometry;
  regions: MapArea[];
  area?: MapArea;
  /** Click handler for a pill: pressing the one already shown frames it again. */
  again: (current: boolean) => (event: MouseEvent) => void;
  selected?: string;
  onSelect: (id: string) => void;
}) {
  const areaPills = useRef<HTMLElement>(null);
  useStripScroll(areaPills);
  const areas = trip.mapAreas ?? [];
  const at = new Map(geometry.points.map((p) => [p.id, p]));
  const inArea = (id: string) => {
    const point = at.get(id);
    return !area || !point || contains(area.bounds, point.coords);
  };
  const legs = routeLegs(geometry).filter((leg) => inArea(leg.from) || inArea(leg.to));
  const byDay = new Map<number, RouteLeg[]>();
  for (const leg of legs) byDay.set(leg.depart.day, [...(byDay.get(leg.depart.day) ?? []), leg]);
  const name = (id: string) => pointName(geometry, id, areas);

  return (
    <>
      <nav ref={areaPills} aria-label="表示エリア" className="pills">
        <AreaPill href={routeHref({ view: "map", param: "all" })} current={!area} again={again}>
          全行程
        </AreaPill>
        {regions.map((r) => (
          <AreaPill
            key={r.id}
            href={routeHref({ view: "map", param: r.id })}
            current={r === area}
            again={again}
          >
            {r.name}
          </AreaPill>
        ))}
      </nav>
      <div className="sheet-title">
        <h2>
          移動 <span className="num">{legs.length}</span>回
        </h2>
      </div>
      {legs.length === 0 ? (
        <p className="map-empty">この範囲には飛行機や列車の移動がない。</p>
      ) : (
        <div className="map-list legs" data-cat="move">
          {[...byDay].map(([d, dayLegs]) => (
            <section key={d} aria-labelledby={`map-day-${d}`}>
              <h3 id={`map-day-${d}`} className="sr-only">
                {d}日目 {formatDate(trip.days[d - 1].date)}の移動
              </h3>
              <ul>
                {dayLegs.map((leg) => {
                  const id = legKey(leg.n);
                  return (
                    <li key={leg.n}>
                      <button
                        type="button"
                        className="spot"
                        aria-pressed={selected === id}
                        onClick={() => onSelect(id)}
                      >
                        <span className="thumb">
                          {/* routeLegs keeps flights, trains, buses and boats only: never "unknown". */}
                          <Tile icon={MODES[leg.mode as TransportMode].icon} category="move" />
                          <span className="badge">{leg.n}</span>
                        </span>
                        <span className="spot-body">
                          <b>
                            {name(leg.from)}
                            <span className="sr-only">から</span>
                            <ArrowRight size={EM} aria-hidden />
                            {name(leg.to)}
                          </b>
                          <small className="num">{legSummary(trip, leg)}</small>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

/** 日ごとの予定: 日のピルと、その日の予定（訪れる順の番号）。 */
function DaySheet({
  trip,
  geometry,
  day,
  today,
  routeOf,
  reframe,
  selected,
  onSelect,
}: {
  trip: Trip;
  geometry: TripGeometry;
  day: number;
  today?: number;
  routeOf: (n: number) => Route;
  /** Frames the day again: its pill pressed while it is shown. */
  reframe: () => void;
  selected?: string;
  onSelect: (id: string) => void;
}) {
  const stops = dayStops(geometry, day);
  const pills = useRef<HTMLElement>(null);
  useStripScroll(pills);
  useEffect(() => centerIn(pills.current, '[aria-current="page"]', false), [day]);

  return (
    <>
      <nav ref={pills} aria-label="表示する日" className="pills">
        {trip.days.map((d, i) => {
          const n = i + 1;
          const { md, wd } = shortDate(d.date);
          return (
            <a
              key={d.date}
              href={routeHref(routeOf(n))}
              aria-current={n === day ? "page" : undefined}
              className={`hit ${n === day ? "on" : ""}`}
              onClick={(event) => {
                // Stepping through days should not fill the back button's history.
                event.preventDefault();
                if (n === day) reframe();
                else replaceRoute(routeOf(n));
              }}
            >
              <span lang="en">{n === today ? "Today" : `Day ${n}`}</span>
              <small>
                {md} {wd}
              </small>
            </a>
          );
        })}
      </nav>
      <section aria-labelledby={`map-day-${day}`}>
        <div className="sheet-title">
          <h2 id={`map-day-${day}`}>
            <span className="sr-only">
              {day}日目 {formatDate(trip.days[day - 1].date)}{" "}
            </span>
            {trip.days[day - 1].area}
          </h2>
        </div>
        {stops.length === 0 ? (
          <p className="map-empty">この日は地図に出す地点がない。</p>
        ) : (
          <ul className="map-list">
            {stops.map(({ point, visit, n }) => (
              <li key={visit.seq}>
                <button
                  type="button"
                  className="spot"
                  aria-pressed={selected === point.id}
                  onClick={() => onSelect(point.id)}
                >
                  <span className="thumb">
                    {point.photo ? (
                      <Photo photo={point.photo} sizes="52px" alt="" />
                    ) : (
                      <Tile kind={visit.kind} size="lg" />
                    )}
                    <span className="badge">{n}</span>
                  </span>
                  <span className="spot-body">
                    <b>{visit.title}</b>
                    {(visit.time || visit.stay) && (
                      <small className="num">
                        {[visit.time, visit.stay && `所要時間 ${formatDuration(visit.stay)}`]
                          .filter(Boolean)
                          .join("　")}
                      </small>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function AreaPill({
  href,
  current,
  again,
  children,
}: {
  href: string;
  current: boolean;
  again: (current: boolean) => (event: MouseEvent) => void;
  children: string;
}) {
  return (
    <a
      href={href}
      onClick={again(current)}
      aria-current={current ? "page" : undefined}
      className={`hit ${current ? "on" : ""}`}
    >
      {children}
    </a>
  );
}

type SheetState = "peek" | "half" | "full";

/**
 * スマートフォンのシートの高さ: 見出しだけ（peek）、半分（half）、ほぼ全部（full）。
 * つまみを引いて動かし、離すと近い高さに止まる。つまみを押す（Enter でも）と半分と全部を行き来する。
 */
function useSheet() {
  const [vh, setVh] = useState(() => window.innerHeight);
  const [state, setState] = useState<SheetState>("half");
  const [drag, setDrag] = useState<number>();
  const start = useRef<{ y: number; h: number; moved: boolean }>(undefined);
  useEffect(() => {
    const resize = () => setVh(window.innerHeight);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const heights: Record<SheetState, number> = {
    peek: 300,
    half: Math.max(320, Math.round(vh * 0.48)),
    full: Math.max(360, vh - 56),
  };
  const height = drag ?? heights[state];

  const handlers = {
    onPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
      event.currentTarget.setPointerCapture(event.pointerId);
      start.current = { y: event.clientY, h: height, moved: false };
    },
    onPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
      const s = start.current;
      if (!s) return;
      const dy = event.clientY - s.y;
      if (Math.abs(dy) > 6) s.moved = true;
      if (s.moved) setDrag(Math.min(heights.full, Math.max(heights.peek, s.h - dy)));
    },
    onPointerUp() {
      const s = start.current;
      if (s?.moved && drag !== undefined) {
        const nearest = (Object.keys(heights) as SheetState[]).sort(
          (a, b) => Math.abs(heights[a] - drag) - Math.abs(heights[b] - drag),
        )[0];
        setState(nearest);
      }
      setDrag(undefined);
    },
    onPointerCancel() {
      start.current = undefined;
      setDrag(undefined);
    },
    onClick() {
      // A drag ends with a click too; only a tap (or Enter) toggles.
      if (start.current?.moved) {
        start.current = undefined;
        return;
      }
      start.current = undefined;
      setState((s) => (s === "full" ? "half" : "full"));
    },
  };
  return {
    state,
    set: setState,
    height,
    dragging: drag !== undefined,
    /** What the map keeps clear when framing: the sheet at most half up. */
    inset: Math.min(heights[state], heights.half),
    handlers,
  };
}
