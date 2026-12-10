import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { isObject } from "../lib/guards";
import { sortByOrder, useReorder } from "../lib/reorder";
import { readJson, storageKey, writeJson } from "../lib/sync";
import type { Trip } from "../types/trip";
import {
  BLOCK_TITLE,
  FIELD,
  FIELD_INPUT,
  SUBMIT,
  TAP_LINK,
  VIEW_SECTION,
  VIEW_TITLE,
} from "./classes";
import { Costs } from "./Costs";
import { RemoveButton } from "./Marks";
import { ReorderHandle } from "./Reorder";

/** 情報: メモ、持ち物、費用。PC では 2 列に分ける。写真の出典は各写真のそばに出す。 */
export function InfoView({ trip }: { trip: Trip }) {
  return (
    <section aria-labelledby="info-heading" className={VIEW_SECTION}>
      <h2 id="info-heading" className={VIEW_TITLE}>
        情報
      </h2>

      <div className="lg:mt-4 lg:grid lg:grid-cols-2 lg:gap-x-12">
        <div>
          {trip.notes && trip.notes.length > 0 && (
            <ul className="mt-6 grid gap-3">
              {trip.notes.map((note) => (
                <li key={note.title} className="rounded-lg bg-paper p-4">
                  <h3 className="text-lg font-bold">{note.title}</h3>
                  <p className="mt-1">{note.body}</p>
                  {note.href && (
                    <p className="mt-1">
                      <a
                        href={note.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-print-url={note.href}
                        className={TAP_LINK}
                      >
                        {note.linkLabel ?? note.href}
                      </a>
                    </p>
                  )}
                </li>
              ))}
            </ul>
          )}
          {trip.packing && (
            <Packing items={trip.packing} storageKey={storageKey(trip.title, "packing")} />
          )}
        </div>
        <div>{trip.budget && <Costs trip={trip} budget={trip.budget} />}</div>
      </div>
    </section>
  );
}

type PackingEdits = { added: string[]; removed: string[]; order?: string[] };

const isTexts = (v: unknown): v is string[] =>
  Array.isArray(v) && v.every((x) => typeof x === "string");
const isPackingEdits = (v: unknown): v is PackingEdits =>
  isObject(v) &&
  isTexts(v.added) &&
  isTexts(v.removed) &&
  (v.order === undefined || isTexts(v.order));

/**
 * 持ち物。旅のデータの一覧を初期値にして、チェック・追加・削除をこの端末にだけ保存する
 * （通信なしでも使える）。保存するのは差分だけなので、データ側の一覧を直しても反映される。
 */
function Packing({ items, storageKey }: { items: string[]; storageKey: string }) {
  const [checked, setChecked] = useState<string[]>(() => readJson(storageKey, isTexts) ?? []);
  const [edits, setEdits] = useState<PackingEdits>(
    () => readJson(`${storageKey}:edits`, isPackingEdits) ?? { added: [], removed: [] },
  );
  const [draft, setDraft] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => writeJson(storageKey, checked), [checked, storageKey]);
  useEffect(() => writeJson(`${storageKey}:edits`, edits), [edits, storageKey]);

  const all = [...items.filter((i) => !edits.removed.includes(i)), ...edits.added];
  const reorder = useReorder(sortByOrder(all, String, edits.order), (order, moved) => {
    setEdits((prev) => ({ ...prev, order }));
    setMessage(`「${moved}」を${order.indexOf(moved) + 1}番目に移動した`);
  });
  const list = sortByOrder(all, String, reorder.order);

  const toggle = (item: string) =>
    setChecked((prev) => (prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]));

  const remove = (item: string) => {
    setEdits((prev) =>
      items.includes(item)
        ? { ...prev, removed: [...prev.removed, item] }
        : { ...prev, added: prev.added.filter((x) => x !== item) },
    );
    setChecked((prev) => prev.filter((x) => x !== item));
    setMessage(`「${item}」を削除した`);
  };

  const add = () => {
    const item = draft.trim();
    if (!item) return;
    if (list.includes(item)) {
      setMessage(`「${item}」はすでに一覧にある`);
      return;
    }
    setEdits((prev) =>
      items.includes(item)
        ? { ...prev, removed: prev.removed.filter((x) => x !== item) }
        : { ...prev, added: [...prev.added, item] },
    );
    setDraft("");
    setMessage(`「${item}」を追加した`);
  };

  const restore = () => {
    setEdits((prev) => ({ ...prev, removed: [] }));
    setMessage("初期の持ち物に戻した");
  };

  return (
    <section className="mt-8" aria-labelledby="packing-heading">
      <h3 id="packing-heading" className={BLOCK_TITLE}>
        持ち物
      </h3>
      <p className="mt-1 text-sm text-ink-2">
        チェック・追加・削除・並び替えは、この端末にだけ保存。
        <span className="num ml-2 font-bold text-ink">
          {checked.filter((c) => list.includes(c)).length}/{list.length}
        </span>
      </p>
      <div className="mt-3 rounded-lg bg-paper px-4 pb-4">
        <ul>
          {list.map((item) => {
            const done = checked.includes(item);
            return (
              <li
                key={item}
                {...reorder.rowProps(item)}
                className="reorder-row flex items-center gap-2 border-b border-rule"
              >
                <ReorderHandle label={item} props={reorder.handle(item)} />
                <label className="flex min-h-tap min-w-0 flex-1 cursor-pointer items-center gap-3 py-1">
                  <input
                    type="checkbox"
                    checked={done}
                    onChange={() => toggle(item)}
                    className="check-pop size-[22px] shrink-0 accent-accent"
                  />
                  <span className={`strike ${done ? "is-done text-ink-2" : ""}`}>{item}</span>
                </label>
                <RemoveButton
                  label={item}
                  onClick={() => remove(item)}
                  className="shrink-0 print:hidden"
                />
              </li>
            );
          })}
        </ul>
        <form
          className="mt-3 flex gap-2 print:hidden"
          onSubmit={(event) => {
            event.preventDefault();
            add();
          }}
        >
          <label className={`${FIELD} flex-1`}>
            <span className="sr-only">追加する持ち物</span>
            <input
              type="text"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="持ち物を追加"
              enterKeyHint="done"
              className={FIELD_INPUT}
            />
          </label>
          <button type="submit" disabled={!draft.trim()} className={`${SUBMIT} shrink-0`}>
            <Plus size={16} aria-hidden />
            追加
          </button>
        </form>
      </div>
      {edits.removed.length > 0 && (
        <p className="mt-2 print:hidden">
          <button type="button" onClick={restore} className={TAP_LINK}>
            初期の持ち物に戻す
          </button>
        </p>
      )}
      <p role="status" className="sr-only">
        {message}
      </p>
    </section>
  );
}
