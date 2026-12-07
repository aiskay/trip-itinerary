import type { Money } from "../types/trip";

/*
 * 費用の追加・削除・並び替え。旅のデータの費用を初期値にして、差分（足した項目、消した項目の id、
 * 並び順）だけを持つ。
 * 同じ処理を、画面（端末保存のとき）と Worker（全員で共用するとき）の両方で使う。
 */

export type AddedCost = { id: string; label: string; cost: Money };
/** `order` is the ids in the order the travellers arranged them (data items use their label). */
export type CostEdits = { added: AddedCost[]; removed: string[]; order?: string[] };
export type CostOp =
  | { type: "add"; item: AddedCost }
  | { type: "remove"; id: string }
  | { type: "order"; ids: string[] }
  | { type: "restore" };

export const EMPTY_EDITS: CostEdits = { added: [], removed: [] };
export const LABEL_MAX = 60;
const ITEMS_MAX = 200;
const ORDER_MAX = 400;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isId = (v: unknown): v is string =>
  typeof v === "string" && v.length > 0 && v.length <= LABEL_MAX;
const isIds = (v: unknown, max: number): v is string[] =>
  Array.isArray(v) && v.length <= max && v.every(isId);

function isCost(v: unknown): v is AddedCost {
  if (!isObject(v) || !isId(v.id) || typeof v.label !== "string" || !isObject(v.cost)) return false;
  const { amount, currency } = v.cost;
  const label = v.label.trim();
  return (
    label.length > 0 &&
    label.length <= LABEL_MAX &&
    typeof amount === "number" &&
    Number.isFinite(amount) &&
    amount >= 0 &&
    amount < 1e9 &&
    typeof currency === "string" &&
    /^[A-Z]{3}$/.test(currency)
  );
}

export function isEdits(v: unknown): v is CostEdits {
  return (
    isObject(v) &&
    Array.isArray(v.added) &&
    v.added.length <= ITEMS_MAX &&
    v.added.every(isCost) &&
    isIds(v.removed, ITEMS_MAX) &&
    (v.order === undefined || isIds(v.order, ORDER_MAX))
  );
}

export function isOp(v: unknown): v is CostOp {
  if (!isObject(v)) return false;
  if (v.type === "add") return isCost(v.item);
  if (v.type === "remove") return isId(v.id);
  if (v.type === "order") return isIds(v.ids, ORDER_MAX);
  return v.type === "restore";
}

/** Applies one edit. Returns the edits unchanged when the op would exceed the limits. */
export function applyOp(edits: CostEdits, op: CostOp): CostEdits {
  switch (op.type) {
    case "add": {
      if (edits.added.length >= ITEMS_MAX || edits.added.some((a) => a.id === op.item.id)) {
        return edits;
      }
      const item = { ...op.item, label: op.item.label.trim() };
      return { ...edits, added: [...edits.added, item] };
    }
    case "remove":
      if (edits.added.some((a) => a.id === op.id)) {
        return { ...edits, added: edits.added.filter((a) => a.id !== op.id) };
      }
      if (edits.removed.includes(op.id) || edits.removed.length >= ITEMS_MAX) return edits;
      return { ...edits, removed: [...edits.removed, op.id] };
    case "order":
      return { ...edits, order: [...new Set(op.ids)] };
    case "restore":
      return { ...edits, removed: [] };
  }
}
