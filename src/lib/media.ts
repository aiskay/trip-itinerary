import { useSyncExternalStore } from "react";

/** One MediaQueryList per query, with a stable subscribe, so a render does not re-subscribe. */
const queries = new Map<
  string,
  { list: MediaQueryList; subscribe: (onChange: () => void) => () => void }
>();

function media(query: string) {
  let entry = queries.get(query);
  if (!entry) {
    const list = window.matchMedia(query);
    entry = {
      list,
      subscribe: (onChange) => {
        list.addEventListener("change", onChange);
        return () => list.removeEventListener("change", onChange);
      },
    };
    queries.set(query, entry);
  }
  return entry;
}

/** True while the media query matches, e.g. `useMedia("(min-width: 1280px)")`. */
export function useMedia(query: string) {
  const { list, subscribe } = media(query);
  return useSyncExternalStore(subscribe, () => list.matches);
}

/** Whether to skip animated scrolling and camera moves right now. */
export function prefersReducedMotion() {
  return media("(prefers-reduced-motion: reduce)").list.matches;
}
