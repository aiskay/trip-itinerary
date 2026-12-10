import { useEffect } from "react";

/*
 * Lists the travellers share through the Worker (costs, vouchers), with the same fallback:
 * - shared:  the Worker answered, so everyone sees and edits one list (a Durable Object).
 * - offline: the Worker was reached before, but not now. Shows the last list read; no edits.
 * - local:   no Worker behind this site (e.g. Cloudflare Drop). Edits stay on this device.
 */
export type SyncMode = "loading" | "shared" | "offline" | "local";

export const isEditable = (mode: SyncMode) => mode === "shared" || mode === "local";

/** A note on how the page works (where edits are saved), shown with Note: its kind picks the icon. */
export type NoteKind = SyncMode | "info";

/** One note: a short fact, and an optional second line that qualifies it. */
export type NoteContent = { kind: NoteKind; text: string; sub?: string };

/** localStorage / IndexedDB name for one trip's data, e.g. `shiori:<title>:costs`. */
export const storageKey = (trip: string, name: string) => `shiori:${trip}:${name}`;

/** A stored JSON value, or undefined when it is missing, unreadable or not the expected shape. */
export function readJson<T>(key: string, guard: (v: unknown) => v is T): T | undefined {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return guard(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

export function writeJson(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the list still works until the page is closed.
  }
}

/** An API path such as `api/costs`, resolved next to the page (the site may live in a folder). */
export const apiUrl = (path: string) => new URL(path, document.baseURI);

/**
 * GETs an API path. `value` is the parsed body only when the answer is JSON: a site without the
 * Worker answers with its HTML page instead. Throws when the network is down.
 */
export async function getJson(path: string) {
  const response = await fetch(apiUrl(path), { cache: "no-store" });
  const isJson = response.headers.get("content-type")?.includes("application/json") ?? false;
  const value: unknown = isJson ? await response.json() : undefined;
  return { ok: response.ok, status: response.status, isJson, value };
}

/** Sends a change. Resolves to the answer's JSON when the Worker took it, else undefined. */
export async function send(path: string, init: RequestInit): Promise<unknown> {
  const response = await fetch(apiUrl(path), init);
  return response.ok ? response.json() : undefined;
}

/**
 * Loads now, and again when the page comes back to the front or the network returns, to pick
 * up what the others changed. A load that finishes after unmount is dropped.
 */
export function useSharedRefresh<S>(load: () => Promise<S>, apply: (state: S) => void) {
  useEffect(() => {
    let current = true;
    const refresh = () =>
      void load().then((state) => {
        if (current) apply(state);
      });
    refresh();
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", refresh);
    return () => {
      current = false;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", refresh);
    };
  }, [load, apply]);
}
