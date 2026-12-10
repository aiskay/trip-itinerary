import trip from "@trip/trip";
import { lazy, memo, Suspense, useEffect, useRef, useState } from "react";
import { Bookings } from "./components/Bookings";
import { Hero, TopBar } from "./components/Cover";
import { DayPlan } from "./components/DayPlan";
import { DayTabs } from "./components/DayTabs";
import { GuideView } from "./components/Guide";
import { InfoView } from "./components/InfoView";
import { MapView } from "./components/MapView";
import { ViewNav } from "./components/ViewNav";
import { CreditsContext } from "./lib/credits";
import { areaOfDay, boundsOf, pointsOfDay, tripGeometry } from "./lib/geo";
import { useMedia } from "./lib/media";
import { useSwipe } from "./lib/swipe";
import { replaceRoute, routeHref, useNow, useRoute } from "./lib/route";
import { tripStatus } from "./lib/time";

const TripMap = lazy(() => import("./components/map/TripMap"));

/** Points and legs of the whole route; the trip data never changes while the page is open. */
const geometry = tripGeometry(trip);
const dayAreas = trip.days.map((day, i) => areaOfDay(trip, geometry, day, i + 1));

export function App() {
  const route = useRoute();
  const now = useNow();
  const status = tripStatus(trip, now);
  const today = status.phase === "during" ? status.dayIndex + 1 : undefined;
  const wide = useMedia("(min-width: 1280px)");

  // Day shown in 旅程: the URL's day, else the last day viewed, else today, else day 1.
  const requested = route.view === "plan" ? Number(route.param) : NaN;
  const valid = Number.isInteger(requested) && requested >= 1 && requested <= trip.days.length;
  const [lastDay, setLastDay] = useState<number>();
  if (valid && requested !== lastDay) setLastDay(requested);
  const dayNumber = valid ? requested : (lastDay ?? today ?? 1);
  const dayArea = dayAreas[dayNumber - 1];
  const planHref = routeHref({ view: "plan", param: String(dayNumber) });

  // 地図: the area in the URL (#map/all for the whole route), else today's area during the
  // trip, else the whole route.
  const mapArea =
    route.view !== "map" || route.param === "all"
      ? undefined
      : route.param
        ? trip.mapAreas?.find((a) => a.id === route.param)
        : today
          ? dayAreas[today - 1]
          : undefined;

  useEffect(() => {
    document.title = `${trip.title}${trip.sample ? "（サンプル）" : ""}｜旅のしおり`;
  }, []);

  // After switching view or day, bring its top into view if the reader had scrolled past it.
  // Bookings opened from a timeline link scroll to that booking themselves.
  const shown = `${route.view}/${route.view === "plan" ? dayNumber : (route.param ?? "")}`;
  const lastShown = useRef(shown);
  useEffect(() => {
    if (lastShown.current === shown) return;
    lastShown.current = shown;
    if (route.view === "bookings" && route.param) return;
    const top = document.getElementById(route.view === "plan" ? "day-panel" : "main");
    if (top && top.getBoundingClientRect().top < 0) top.scrollIntoView({ block: "start" });
  }, [shown, route.view, route.param]);

  const selectDay = (n: number) => replaceRoute({ view: "plan", param: String(n) });

  // スマートフォン（縦向きと横向き）だけ、旅程を左右にスワイプして前後の日に移る。
  const phone = useMedia("(max-width: 767.98px), (max-height: 500px)");
  const panelRef = useRef<HTMLElement>(null);
  useSwipe(panelRef, phone && route.view === "plan", (step) => {
    const next = dayNumber + step;
    if (next >= 1 && next <= trip.days.length) selectDay(next);
  });

  return (
    <CreditsContext value={trip.credits}>
      <a
        href="#main"
        onClick={(event) => {
          event.preventDefault();
          document.getElementById("main")?.focus();
        }}
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-40 focus:bg-paper focus:p-2"
      >
        本文へ移動
      </a>
      {trip.sample && (
        <p className="bg-night px-4 py-2 text-center text-xs text-ink-3">
          サンプル。ホテルと料金は架空。便の時刻は目安。
        </p>
      )}
      <TopBar trip={trip} view={route.view} planHref={planHref} />
      {route.view === "plan" && <Hero trip={trip} status={status} now={now} />}

      {/* Re-mounted per view so each view fades in when it is chosen. */}
      <main
        key={route.view}
        id="main"
        tabIndex={-1}
        className={`view-fade focus:outline-none ${route.view === "map" ? "pb-nav-safe lg:pb-0" : "pb-nav-safe lg:pb-16"}`}
      >
        {route.view === "plan" && (
          <>
            <div
              data-print="hide"
              className="lg:mx-auto lg:grid lg:max-w-[1360px] lg:grid-cols-[var(--spacing-rail)_minmax(0,1fr)] lg:gap-x-12 lg:px-8 lg:pt-12 xl:grid-cols-[var(--spacing-rail)_minmax(0,600px)_minmax(0,1fr)]"
            >
              {/* Below lg the folded route map scrolls away and DayTabs shows its own fixed bar; on lg it sticks in the left rail. */}
              <div className="contents lg:sticky lg:top-[calc(var(--spacing-bar)+24px)] lg:block lg:self-start">
                <DayTabs
                  days={trip.days}
                  countries={trip.countries}
                  selected={dayNumber}
                  today={today}
                  onSelect={selectDay}
                />
              </div>
              <DayPlan
                ref={panelRef}
                trip={trip}
                day={trip.days[dayNumber - 1]}
                number={dayNumber}
                now={now}
                mapHref={routeHref({ view: "map", param: dayArea?.id ?? "all" })}
                tabbed
              />
              {wide && (
                <div className="sticky top-[calc(var(--spacing-bar)+24px)] h-[calc(100dvh-var(--spacing-bar)-48px)] self-start">
                  <Suspense fallback={<div className="size-full rounded-xl bg-mist" />}>
                    <DayMap day={dayNumber} />
                  </Suspense>
                </div>
              )}
            </div>
            <PrintDays />
          </>
        )}
        {route.view === "map" && <MapView trip={trip} geometry={geometry} area={mapArea} />}
        {route.view === "bookings" && <Bookings trip={trip} focus={route.param} />}
        {route.view === "guide" && <GuideView trip={trip} id={route.param} />}
        {route.view === "info" && <InfoView trip={trip} />}
      </main>

      <ViewNav current={route.view} planHref={planHref} variant="float" />
    </CreditsContext>
  );
}

/**
 * Printing shows every day, one per page. Hidden on screen, and drawn once: it has no props, so
 * picking a day or the minute tick does not redraw every day (the "いま" mark is not printed).
 */
const PrintDays = memo(function PrintDays() {
  return (
    <div data-print="only" className="hidden">
      {trip.days.map((day, i) => (
        <DayPlan key={day.date} trip={trip} day={day} number={i + 1} />
      ))}
    </div>
  );
});

/** PC only: the day's route beside the timeline, framed on the day's area. */
function DayMap({ day }: { day: number }) {
  const [selection, setSelection] = useState<{ day: number; id?: string }>({ day });
  const frame =
    dayAreas[day - 1]?.bounds ?? boundsOf(pointsOfDay(geometry, day).map((p) => p.coords));
  return (
    <TripMap
      trip={trip}
      geometry={geometry}
      frame={frame}
      focusDay={day}
      selected={selection.day === day ? selection.id : undefined}
      onSelect={(id) => setSelection({ day, id })}
      label={`${day}日目の地図`}
      className="size-full overflow-hidden rounded-xl"
    />
  );
}
