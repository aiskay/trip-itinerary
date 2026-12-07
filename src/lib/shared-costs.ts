import { useCallback, useEffect, useState } from "react";
import { applyOp, EMPTY_EDITS, isEdits, type CostEdits, type CostOp } from "./cost-edits";

/**
 * Where the cost edits live:
 * - shared:  the Worker's `api/costs` answered, so everyone sees and edits one list (a Durable Object).
 * - offline: the Worker was reached before, but not now. Shows the last list read; no edits.
 * - local:   no Worker behind this site (e.g. Cloudflare Drop). Edits stay on this device.
 */
export type CostMode = "loading" | "shared" | "offline" | "local";

function read(key: string): CostEdits | undefined {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    return isEdits(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

function write(key: string, edits: CostEdits) {
  try {
    localStorage.setItem(key, JSON.stringify(edits));
  } catch {
    // Storage full or blocked: the list still works until the page is closed.
  }
}

type State = { mode: CostMode; edits: CostEdits };

/** Asks the Worker for the shared list, and falls back to what this device has. */
async function fetchState(endpoint: string, localKey: string, sharedKey: string): Promise<State> {
  try {
    const response = await fetch(new URL(endpoint, document.baseURI), { cache: "no-store" });
    const json = response.headers.get("content-type")?.includes("application/json");
    const value: unknown = response.ok && json ? await response.json() : undefined;
    if (isEdits(value)) {
      write(sharedKey, value);
      return { mode: "shared", edits: value };
    }
    // The site answered, but without the Worker: keep the list on this device.
    return { mode: "local", edits: read(localKey) ?? EMPTY_EDITS };
  } catch {
    const cached = read(sharedKey);
    return cached
      ? { mode: "offline", edits: cached }
      : { mode: "local", edits: read(localKey) ?? EMPTY_EDITS };
  }
}

export function useCostEdits(trip: string) {
  const localKey = `shiori:${trip}:costs`;
  const sharedKey = `${localKey}:shared`;
  const endpoint = "api/costs";

  const [mode, setMode] = useState<CostMode>("loading");
  const [edits, setEdits] = useState<CostEdits>(
    () => read(sharedKey) ?? read(localKey) ?? EMPTY_EDITS,
  );

  useEffect(() => {
    let current = true;
    const refresh = () =>
      void fetchState(endpoint, localKey, sharedKey).then((state) => {
        if (!current) return;
        setMode(state.mode);
        setEdits(state.edits);
      });
    refresh();
    // Pick up what the others changed when the page comes back to the front or the network returns.
    const onVisible = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", refresh);
    return () => {
      current = false;
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", refresh);
    };
  }, [endpoint, localKey, sharedKey]);

  /** Applies one edit. Resolves to false when it could not be saved. */
  const apply = useCallback(
    async (op: CostOp): Promise<boolean> => {
      if (mode === "local") {
        setEdits((prev) => {
          const next = applyOp(prev, op);
          write(localKey, next);
          return next;
        });
        return true;
      }
      if (mode !== "shared") return false;
      try {
        const response = await fetch(new URL(endpoint, document.baseURI), {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(op),
        });
        const value: unknown = response.ok ? await response.json() : undefined;
        if (!isEdits(value)) return false;
        write(sharedKey, value);
        setEdits(value);
        return true;
      } catch {
        return false;
      }
    },
    [endpoint, localKey, mode, sharedKey],
  );

  return { mode, edits, apply };
}
