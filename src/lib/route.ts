import { useEffect, useState, useSyncExternalStore } from "react";

/**
 * View state lives in the URL hash so it survives reloads and can be shared:
 *   #plan/3 → 旅程の3日目   #map/cusco → 地図のクスコ   #bookings/aa168 → 予約の AA 168
 *   #guide → ガイド一覧   #guide/machu-picchu → マチュピチュのガイド   #info → 情報
 * Hash routing needs no server rewrite rules, which Cloudflare Drop does not offer.
 */
export type View = "plan" | "map" | "bookings" | "guide" | "info";
export type Route = { view: View; param?: string };

const VIEWS: View[] = ["plan", "map", "bookings", "guide", "info"];

function parseRoute(hash: string): Route {
  const [view, param] = decodeURIComponent(hash.replace(/^#/, "")).split("/");
  if (!VIEWS.includes(view as View)) return { view: "plan" };
  return { view: view as View, param: param || undefined };
}

export function routeHref({ view, param }: Route) {
  return param ? `#${view}/${encodeURIComponent(param)}` : `#${view}`;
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
