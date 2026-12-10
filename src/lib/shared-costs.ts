import { useCallback, useState } from "react";
import { applyOp, EMPTY_EDITS, isEdits, type CostEdits, type CostOp } from "./cost-edits";
import {
  getJson,
  readJson,
  send,
  storageKey,
  useSharedRefresh,
  writeJson,
  type SyncMode,
} from "./sync";

/** Where the cost edits live (src/lib/sync.ts). */
const ENDPOINT = "api/costs";

type State = { mode: SyncMode; edits: CostEdits };

/** Asks the Worker for the shared list, and falls back to what this device has. */
async function fetchState(localKey: string, sharedKey: string): Promise<State> {
  try {
    const { ok, value } = await getJson(ENDPOINT);
    if (ok && isEdits(value)) {
      writeJson(sharedKey, value);
      return { mode: "shared", edits: value };
    }
    // The site answered, but without the Worker: keep the list on this device.
    return { mode: "local", edits: readJson(localKey, isEdits) ?? EMPTY_EDITS };
  } catch {
    const cached = readJson(sharedKey, isEdits);
    return cached
      ? { mode: "offline", edits: cached }
      : { mode: "local", edits: readJson(localKey, isEdits) ?? EMPTY_EDITS };
  }
}

export function useCostEdits(trip: string) {
  const localKey = storageKey(trip, "costs");
  const sharedKey = `${localKey}:shared`;

  const [mode, setMode] = useState<SyncMode>("loading");
  const [edits, setEdits] = useState<CostEdits>(
    () => readJson(sharedKey, isEdits) ?? readJson(localKey, isEdits) ?? EMPTY_EDITS,
  );

  useSharedRefresh(
    useCallback(() => fetchState(localKey, sharedKey), [localKey, sharedKey]),
    useCallback((state: State) => {
      setMode(state.mode);
      setEdits(state.edits);
    }, []),
  );

  /** Applies one edit. Resolves to false when it could not be saved. */
  const apply = useCallback(
    async (op: CostOp): Promise<boolean> => {
      if (mode === "local") {
        setEdits((prev) => {
          const next = applyOp(prev, op);
          writeJson(localKey, next);
          return next;
        });
        return true;
      }
      if (mode !== "shared") return false;
      try {
        const value = await send(ENDPOINT, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(op),
        });
        if (!isEdits(value)) return false;
        writeJson(sharedKey, value);
        setEdits(value);
        return true;
      } catch {
        return false;
      }
    },
    [localKey, mode, sharedKey],
  );

  return { mode, edits, apply };
}
