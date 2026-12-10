import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * View state lives in the URL hash so it survives reloads and can be shared:
 *   #plan/3 → 旅程の3日目   #map/all → 地図の旅のルート   #map/peru-bolivia → その地域のルート
 *   #map/cusco/5 → 地図の日ごとの予定（5日目、クスコ）   #bookings/aa168 → 予約の AA 168
 *   #guide → ガイド一覧   #guide/machu-picchu → マチュピチュのガイド   #info → 情報
 * Hash routing needs no server rewrite rules, which Cloudflare Drop does not offer.
 */
export type View = "plan" | "map" | "bookings" | "guide" | "info";
export type Route = {
  view: View;
  param?: string;
  /** A second part: the day on the map (#map/cusco/5). */ sub?: string;
};

const VIEWS: View[] = ["plan", "map", "bookings", "guide", "info"];

function parseRoute(hash: string): Route {
  const [view, param, sub] = decodeURIComponent(hash.replace(/^#/, "")).split("/");
  if (!VIEWS.includes(view as View)) return { view: "plan" };
  return { view: view as View, param: param || undefined, sub: sub || undefined };
}

export function routeHref({ view, param, sub }: Route) {
  if (!param) return `#${view}`;
  return `#${view}/${encodeURIComponent(param)}${sub ? `/${encodeURIComponent(sub)}` : ""}`;
}

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}

export function useRoute() {
  const hash = useSyncExternalStore(subscribe, () => window.location.hash);
  return parseRoute(hash);
}

/** Switches the day without adding a history entry for every tab tap. */
export function replaceRoute(route: Route) {
  const url = routeHref(route);
  if (window.location.hash === url) return;
  history.replaceState(null, "", url);
  window.dispatchEvent(new HashChangeEvent("hashchange"));
}

/** Current time, refreshed every minute and when the tab becomes visible again. */
export function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const id = window.setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return now;
}
