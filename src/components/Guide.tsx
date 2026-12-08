import { BookOpen, ChevronLeft, ChevronRight, TriangleAlert } from "lucide-react";
import { lazy, Suspense, type ReactNode } from "react";
import { boundsOf } from "../lib/geo";
import { formatWithYen } from "../lib/money";
import { routeHref } from "../lib/route";
import { formatDate, formatDuration } from "../lib/time";
import type { Guide, LngLat, Place, Stop, Trip } from "../types/trip";
import type { GuidePoint } from "./map/GuideMap";
import { ACTION, BLOCK_TITLE, TAP_LINK, VIEW_SECTION, VIEW_TITLE } from "./classes";
import { Unconfirmed } from "./Marks";
import { Photo, PhotoCredit } from "./Photo";

// Loaded only when a guide with a map is opened, like the trip map.
const GuideMap = lazy(() => import("./map/GuideMap"));

/** A day of the trip on which a guide's place is visited. */
type Visit = { day: number; date: string; stop: Stop };

/** Every stop that links to the guide, in travel order. */
function visitsOf(trip: Trip, id: string): Visit[] {
  return trip.days.flatMap((day, i) =>
    day.entries
      .filter((e): e is Stop => e.kind === "stop" && e.guide === id)
      .map((stop) => ({ day: i + 1, date: day.date, stop })),
  );
}

/**
 * The place the guide is about (hours, fee, altitude, time on site): the first stop whose place
 * has hours or a fee, so a stop that only views it from outside (a night view from a bridge)
 * does not stand in for it. Otherwise the first stop with a place.
 */
function placeOf(visits: Visit[]): Place | undefined {
  const places = visits.flatMap((v) => (v.stop.place ? [v.stop.place] : []));
  return places.find((p) => p.hours || p.fee !== undefined) ?? places[0];
}

/** ガイド: 一覧（#guide）と、場所ごとのガイド（#guide/<id>）。 */
export function GuideView({ trip, id }: { trip: Trip; id?: string }) {
  const guide = id ? trip.guides?.find((g) => g.id === id) : undefined;
  return guide ? (
    <GuideArticle key={guide.id} trip={trip} guide={guide} />
  ) : (
    <GuideList trip={trip} />
  );
}

/** 一覧: 地域ごとに、旅で訪れる順に並べる。 */
function GuideList({ trip }: { trip: Trip }) {
  const guides = (trip.guides ?? [])
    .map((guide) => ({ guide, visits: visitsOf(trip, guide.id) }))
    .sort((a, b) => (a.visits[0]?.day ?? Infinity) - (b.visits[0]?.day ?? Infinity));
  const groups: { area: string; items: typeof guides }[] = [];
  for (const item of guides) {
    const last = groups[groups.length - 1];
    if (last?.area === item.guide.area) last.items.push(item);
    else groups.push({ area: item.guide.area, items: [item] });
  }
  const areaName = (id: string) => trip.mapAreas?.find((a) => a.id === id)?.name ?? id;

  return (
    <section aria-labelledby="guide-heading" className={VIEW_SECTION}>
      <h2 id="guide-heading" className={VIEW_TITLE}>
        ガイド
      </h2>
      <p className="mt-1 text-sm text-ink-2">
        訪れる場所の背景と歴史、見どころ、回り方。旅の順に並べている。
      </p>
      {groups.length === 0 && <p className="mt-6">まだガイドはない。</p>}
      {groups.map(({ area, items }) => (
        <section key={area} aria-labelledby={`guide-area-${area}`} className="mt-8">
          <h3 id={`guide-area-${area}`} className={BLOCK_TITLE}>
            {areaName(area)}
          </h3>
          <ul className="mt-3 grid gap-3 lg:grid-cols-2">
            {items.map(({ guide, visits }) => (
              <li key={guide.id}>
                <a
                  href={routeHref({ view: "guide", param: guide.id })}
                  className="flex min-h-tap items-center gap-4 rounded-lg bg-paper p-3 hover:bg-mist"
                >
                  {guide.photo ? (
                    <Photo
                      photo={guide.photo}
                      sizes="80px"
                      className="size-[80px] shrink-0 rounded-md"
                    />
                  ) : (
                    <span className="grid size-[80px] shrink-0 place-items-center rounded-md bg-mist text-ink-2">
                      <BookOpen size={24} aria-hidden />
                    </span>
                  )}
                  <span className="min-w-0 flex-1">
                    <span className="block text-lg font-bold">{guide.name}</span>
                    <span className="mt-1 block text-sm text-ink-2">{guide.summary}</span>
                    {visits[0] && (
                      <span className="num mt-1 block text-xs font-bold">
                        {visits[0].day}日目 {formatDate(visits[0].date)}
                      </span>
                    )}
                  </span>
                  <ChevronRight size={20} aria-hidden className="shrink-0 text-ink-2" />
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  );
}

const SECTIONS = [
  { id: "guide-history", label: "背景と歴史" },
  { id: "guide-sights", label: "見どころ" },
  { id: "guide-routes", label: "回り方" },
  { id: "guide-cautions", label: "注意" },
] as const;

/** 場所ごとのガイド: 概要と基本情報、旅程での予定、背景と歴史、見どころ、回り方、注意、出典。 */
function GuideArticle({ trip, guide }: { trip: Trip; guide: Guide }) {
  const visits = visitsOf(trip, guide.id);
  const place = placeOf(visits);
  const rates = trip.budget?.rates ?? [];
  const area = trip.mapAreas?.find((a) => a.id === guide.area)?.name;
  const facts: [string, string][] = [];
  if (place?.hours) facts.push(["営業時間", place.hours]);
  if (place?.fee)
    facts.push([
      "料金",
      typeof place.fee === "object" ? formatWithYen(place.fee, rates) : place.fee,
    ]);
  if (place?.altitude !== undefined)
    facts.push(["標高", `${place.altitude.toLocaleString("ja-JP")}m`]);
  if (place?.stay) facts.push(["見学の目安", formatDuration(place.stay)]);
  const map = guideMap(guide);
  const sections = SECTIONS.filter((s) => s.id !== "guide-cautions" || guide.cautions?.length);

  return (
    <article aria-labelledby="guide-title" className={`${VIEW_SECTION} flow-text`}>
      <a href={routeHref({ view: "guide" })} className={`${TAP_LINK} gap-1 print:hidden`}>
        <ChevronLeft size={18} aria-hidden />
        ガイド一覧
      </a>

      {guide.photo && (
        <figure className="mt-2">
          <Photo
            photo={guide.photo}
            sizes="(min-width: 1024px) 880px, (min-width: 768px) 640px, calc(100vw - 32px)"
            className="aspect-[16/9] w-full rounded-lg"
          />
          <figcaption>
            <PhotoCredit id={guide.photo.credit} className="mt-1 text-right text-ink-2/70" />
          </figcaption>
        </figure>
      )}

      <header className="mt-4">
        {area && <p className="text-sm font-bold text-ink-2">{area}</p>}
        <h2 id="guide-title" className={`${VIEW_TITLE} mt-1`}>
          {guide.name}
        </h2>
        <p className="mt-2">{guide.summary}</p>
        {guide.unconfirmed && (
          <p className="mt-2 flex flex-wrap items-center gap-2">
            <Unconfirmed />
            <span className="text-xs text-ink-2">出発前に公式情報を確認</span>
          </p>
        )}
      </header>

      {facts.length > 0 && (
        <dl className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-4">
          {facts.map(([term, value]) => (
            <div key={term} className="rounded-md bg-paper px-3 py-2">
              <dt className="text-xs text-ink-2">{term}</dt>
              <dd className="num text-sm font-bold">{value}</dd>
            </div>
          ))}
        </dl>
      )}

      {visits.length > 0 && (
        <div className="mt-4">
          <h3 className="text-sm font-bold">旅程の予定</h3>
          <ul className="mt-1 flex flex-wrap gap-2">
            {visits.map(({ day, date, stop }) => (
              <li key={`${day}-${stop.title}`}>
                <a href={routeHref({ view: "plan", param: String(day) })} className={ACTION}>
                  <span className="num">
                    {day}日目 {formatDate(date)}
                    {stop.time && ` ${stop.time}`}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Section links scroll within the page: the hash already holds the route. */}
      <nav aria-label="このガイドの項目" className="mt-6 flex flex-wrap gap-2 print:hidden">
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            className={ACTION}
            onClick={() => document.getElementById(s.id)?.scrollIntoView({ block: "start" })}
          >
            {s.label}
          </button>
        ))}
      </nav>

      <div className="mt-4 grid gap-3">
        <GuideSection id="guide-history" title="背景と歴史">
          <div className="grid gap-3">
            {guide.history.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}
          </div>
        </GuideSection>

        <GuideSection id="guide-sights" title="見どころ">
          <ul className="divide-y divide-rule">
            {guide.sights.map((sight, i) => (
              <li key={sight.id} className="py-4 first:pt-0 last:pb-0">
                <h4 className="flex items-center gap-2 font-bold">
                  <SightNumber n={i + 1} />
                  {sight.name}
                </h4>
                {sight.photo && (
                  <figure className="mt-2">
                    <Photo
                      photo={sight.photo}
                      sizes="(min-width: 1024px) 832px, (min-width: 768px) 592px, calc(100vw - 64px)"
                      className="aspect-[3/2] w-full rounded-md"
                    />
                    <figcaption>
                      <PhotoCredit
                        id={sight.photo.credit}
                        className="mt-1 text-right text-ink-2/70"
                      />
                    </figcaption>
                  </figure>
                )}
                <p className="mt-2">{sight.body}</p>
              </li>
            ))}
          </ul>
        </GuideSection>

        <GuideSection id="guide-routes" title="回り方">
          {map && (
            <figure className="mb-6">
              <Suspense
                fallback={
                  <div className="aspect-square w-full rounded-md bg-mist md:aspect-[16/10]" />
                }
              >
                <GuideMap
                  points={map.points}
                  path={map.path}
                  focus={map.focus}
                  label={`${guide.name}の地図`}
                  className="aspect-square w-full rounded-md md:aspect-[16/10]"
                />
              </Suspense>
              <figcaption className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-2">
                <span className="flex items-center gap-1">
                  <SightNumber n={1} small />
                  見どころ（番号は上の一覧と同じ）
                </span>
                <span>
                  {map.alongRoads
                    ? `点線は「${map.route}」で通る道の目安`
                    : `点線は「${map.route}」の順路（直線で結んだもの）`}
                </span>
                {map.outside.length > 0 && (
                  <span>{map.outside.join("、")} は地図を縮小すると出る</span>
                )}
                {guide.sights.some((sight) => !sight.at) && (
                  <span>地図にない番号は、範囲が広いか、位置を確かめていない見どころ</span>
                )}
              </figcaption>
            </figure>
          )}
          <div className="grid gap-6">
            {guide.routes.map((route) => (
              <div key={route.name}>
                <h4 className="font-bold">{route.name}</h4>
                <ol className="mt-2 grid gap-3">
                  {route.steps.map((step) => {
                    const n = step.sight ? sightIndex(guide, step.sight) : -1;
                    return (
                      <li key={step.text} className="flex gap-3">
                        {n >= 0 ? (
                          <SightNumber n={n + 1} label={`見どころ ${n + 1}`} />
                        ) : (
                          <span
                            aria-hidden
                            className="grid size-[24px] shrink-0 place-items-center"
                          >
                            <span className="size-[10px] rounded-full border-2 border-ink bg-paper" />
                          </span>
                        )}
                        <span className="min-w-0 flex-1">{step.text}</span>
                      </li>
                    );
                  })}
                </ol>
                {route.note && <p className="mt-2 text-sm text-ink-2">{route.note}</p>}
              </div>
            ))}
          </div>
        </GuideSection>

        {guide.cautions && guide.cautions.length > 0 && (
          <GuideSection id="guide-cautions" title="注意">
            <ul className="grid gap-2">
              {guide.cautions.map((caution) => (
                <li key={caution} className="flex gap-2">
                  <TriangleAlert size={16} aria-hidden className="mt-[5px] shrink-0 text-ink-2" />
                  <span>{caution}</span>
                </li>
              ))}
            </ul>
          </GuideSection>
        )}
      </div>

      {/* 出典は写真のクレジットと同じく、小さく目立たない形で末尾に置く */}
      <footer className="mt-8 text-xs text-ink-2">
        <h3 className="font-bold">出典</h3>
        <ul className="mt-1 grid gap-1">
          {guide.sources.map((source) => (
            <li key={source.url}>
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                data-print-url={source.url}
                className="underline decoration-ink-2/40 decoration-1 underline-offset-[3px] hover:text-ink hover:decoration-ink"
              >
                {source.title}
              </a>
              <span className="num ml-2 text-2xs tracking-normal">{hostOf(source.url)}</span>
            </li>
          ))}
        </ul>
      </footer>
    </article>
  );
}

/** The site a source is on, without "www.", e.g. "machupicchu.gob.pe". */
function hostOf(url: string) {
  return new URL(url).hostname.replace(/^www\./, "");
}

function sightIndex(guide: Guide, id: string) {
  return guide.sights.findIndex((s) => s.id === id);
}

/**
 * What the guide's map draws: every sight with a position (numbered), the other positions on
 * the first route that has them (small dots), and that route's way (`path` along the roads, or
 * straight lines between the steps). The map opens on
 * the route (`focus`); `outside` lists the sight numbers that are off that first view.
 */
function guideMap(guide: Guide) {
  const route = guide.routes.find((r) => r.steps.filter((s) => s.at || s.sight).length >= 2);
  const points: GuidePoint[] = [];
  guide.sights.forEach((sight, i) => {
    if (sight.at) points.push({ coords: sight.at, number: i + 1, label: sight.name });
  });
  const stops: LngLat[] = [];
  for (const step of route?.steps ?? []) {
    const sight = step.sight ? guide.sights.find((s) => s.id === step.sight) : undefined;
    const at = sight?.at ?? step.at;
    if (!at) continue;
    stops.push(at);
    if (!sight && step.label) points.push({ coords: at, label: step.label });
  }
  if (points.length === 0) return undefined;
  // Along the roads when the data has the way; otherwise straight from stop to stop.
  const path = route?.path ?? stops;
  // The map opens on the route; sights away from it stay on the map, a zoom-out away.
  const focus =
    stops.length >= 2 ? [...stops, ...(route?.path ?? [])] : points.map((p) => p.coords);
  const [[west, south], [east, north]] = boundsOf(focus)!;
  const outside = points
    .filter(({ coords: [lng, lat] }) => {
      // boundsOf re-wraps longitudes, which can shift them by a rounding error.
      const e = 1e-9;
      return lng < west - e || lng > east + e || lat < south - e || lat > north + e;
    })
    .flatMap((p) => (p.number ? [p.number] : []));
  return { points, path, focus, outside, alongRoads: !!route?.path, route: route?.name ?? "" };
}

/** The number of a sight: the same round mark in the list, on the map and on the route steps. */
function SightNumber({ n, label, small = false }: { n: number; label?: string; small?: boolean }) {
  return (
    <span
      aria-label={label}
      className={`num grid shrink-0 place-items-center rounded-full bg-accent font-bold text-on-accent ${
        small ? "size-[18px] text-[11px]" : "size-[24px] text-xs"
      }`}
    >
      {n}
    </span>
  );
}

function GuideSection({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      id={id}
      className="scroll-mt-6 rounded-lg bg-paper p-4 md:p-6"
    >
      <h3 id={`${id}-title`} className={BLOCK_TITLE}>
        {title}
      </h3>
      <div className="mt-2">{children}</div>
    </section>
  );
}
