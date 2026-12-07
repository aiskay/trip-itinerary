import { Check, Plus, X } from "lucide-react";
import { useState } from "react";
import { LABEL_MAX } from "../lib/cost-edits";
import { currencyParts, formatMoney, formatYen, toYen, unitName } from "../lib/money";
import { sortByOrder, useReorder } from "../lib/reorder";
import { useCostEdits, type CostMode } from "../lib/shared-costs";
import { formatYearDate } from "../lib/time";
import type { Money, Trip } from "../types/trip";
import { BLOCK_TITLE, TAP_LINK } from "./classes";
import { Unconfirmed } from "./Marks";
import { ReorderHandle } from "./Reorder";

type Row = { id: string; label: string; cost: Money; note?: string; unconfirmed?: boolean };

const SAVE_NOTE: Record<CostMode, string> = {
  loading: "読み込み中。",
  shared: "追加・削除・並び替えは同行者全員に反映される。",
  offline: "通信がないため、最後に読み込んだ一覧を表示。編集は通信が戻ってから。",
  local: "追加・削除・並び替えは、この端末にだけ保存（この公開先では共有できない）。",
};

const FIELD =
  "flex min-h-tap min-w-0 items-center rounded-md bg-mist px-3 focus-within:outline-2 focus-within:outline-accent";

/**
 * 費用。旅のデータの費用を初期値にして、追加・削除できる。Worker のある公開先では同行者全員で
 * 1 つの一覧を共有し、ない公開先（Drop）ではこの端末にだけ保存する（src/lib/shared-costs.ts）。
 */
export function Costs({ trip, budget }: { trip: Trip; budget: NonNullable<Trip["budget"]> }) {
  const { mode, edits, apply } = useCostEdits(trip.title);
  const [message, setMessage] = useState("");
  const editable = mode === "shared" || mode === "local";

  // Items from the trip data are identified by their label.
  const all: Row[] = [
    ...budget.items
      .filter((item) => !edits.removed.includes(item.label))
      .map((item) => ({ ...item, id: item.label })),
    ...edits.added,
  ];
  const reorder = useReorder(
    sortByOrder(all, (r) => r.id, edits.order).map((r) => r.id),
    async (ids, moved) => {
      const ok = await apply({ type: "order", ids });
      const label = all.find((r) => r.id === moved)?.label;
      setMessage(
        ok
          ? `「${label}」を${ids.indexOf(moved) + 1}番目に移動した`
          : "並び替えを保存できなかった。通信を確かめて、もう一度試す。",
      );
    },
  );
  const rows = sortByOrder(all, (r) => r.id, reorder.order);
  const total = rows.reduce((sum, row) => sum + (toYen(row.cost, budget.rates) ?? 0), 0);
  const currencies = [...budget.rates.map((r) => r.currency), "JPY"];

  const remove = async (row: Row) => {
    const ok = await apply({ type: "remove", id: row.id });
    setMessage(
      ok ? `「${row.label}」を削除した` : "削除できなかった。通信を確かめて、もう一度試す。",
    );
  };
  const restore = async () => {
    const ok = await apply({ type: "restore" });
    setMessage(ok ? "初期の費用に戻した" : "戻せなかった。通信を確かめて、もう一度試す。");
  };

  return (
    <section className="mt-8" aria-labelledby="costs-heading">
      <h3 id="costs-heading" className={BLOCK_TITLE}>
        費用
      </h3>
      <p className="mt-1 text-sm text-ink-2">
        {formatYearDate(budget.asOf)}時点のレートで換算。
        <span className="print:hidden">{SAVE_NOTE[mode]}</span>
      </p>
      <ul className="mt-3 flex flex-wrap gap-2 text-sm">
        {budget.rates.map((rate) => (
          <li key={rate.currency} className="num rounded-full bg-paper px-3 py-1">
            1{unitName(rate.currency)}＝{rate.yen}円
          </li>
        ))}
      </ul>
      <div className="mt-3 rounded-lg bg-paper px-4 pt-1 pb-4">
        {/* 3 列（項目 / 金額 / 削除）。金額は円を大きく、現地通貨をその下に小さく出す。 */}
        <table className="w-full table-fixed border-collapse text-left">
          <colgroup>
            {editable && <col className="w-[36px] print:hidden" />}
            <col />
            <col className="w-[104px]" />
            {editable && <col className="w-[40px] print:hidden" />}
          </colgroup>
          <thead>
            <tr className="border-b border-ink text-xs text-ink-2">
              {editable && (
                <th scope="col" className="print:hidden">
                  <span className="sr-only">並び替え</span>
                </th>
              )}
              <th scope="col" className="py-2 pr-3 font-normal">
                項目
              </th>
              <th scope="col" className="py-2 text-right font-normal">
                金額
              </th>
              {editable && (
                <th scope="col" className="print:hidden">
                  <span className="sr-only">削除</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const yen = toYen(row.cost, budget.rates);
              return (
                <tr
                  key={row.id}
                  {...(editable ? reorder.rowProps(row.id) : {})}
                  className="reorder-row border-b border-rule align-top"
                >
                  {editable && (
                    <td className="py-2 print:hidden">
                      <ReorderHandle label={row.label} props={reorder.handle(row.id)} />
                    </td>
                  )}
                  <th scope="row" className="py-2 pr-3 font-normal [overflow-wrap:anywhere]">
                    {row.label}
                    {row.unconfirmed && (
                      <span className="ml-2">
                        <Unconfirmed />
                      </span>
                    )}
                    {row.note && <span className="block text-sm text-ink-2">{row.note}</span>}
                  </th>
                  <td className="num py-2 text-right whitespace-nowrap">
                    <span className="block font-bold">
                      {yen === undefined ? formatMoney(row.cost) : formatYen(yen)}
                    </span>
                    {row.cost.currency !== "JPY" && yen !== undefined && (
                      <span className="block text-sm text-ink-2">{formatMoney(row.cost)}</span>
                    )}
                  </td>
                  {editable && (
                    <td className="py-2 text-right print:hidden">
                      <button
                        type="button"
                        onClick={() => void remove(row)}
                        aria-label={`「${row.label}」を削除`}
                        title="削除"
                        className="hit ml-auto grid size-8 place-items-center rounded-full text-ink-2 hover:bg-mist hover:text-ink"
                      >
                        <X size={16} aria-hidden />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              {editable && <td className="print:hidden" />}
              <th scope="row" className="pt-4 pr-3 text-right font-bold">
                合計
              </th>
              <td className="num pt-4 text-right text-lg font-bold whitespace-nowrap">
                {formatYen(total)}
              </td>
              {editable && <td className="print:hidden" />}
            </tr>
          </tfoot>
        </table>
        {editable && (
          <AddCost
            currencies={currencies}
            onAdd={async (label, cost) => {
              const ok = await apply({
                type: "add",
                item: { id: crypto.randomUUID(), label, cost },
              });
              setMessage(
                ok ? `「${label}」を追加した` : "追加できなかった。通信を確かめて、もう一度試す。",
              );
              return ok;
            }}
          />
        )}
      </div>
      {editable && edits.removed.length > 0 && (
        <p className="mt-2 print:hidden">
          <button type="button" onClick={() => void restore()} className={TAP_LINK}>
            初期の費用に戻す
          </button>
        </p>
      )}
      <p role="status" className="sr-only">
        {message}
      </p>
    </section>
  );
}

/** 費用を足す欄: 項目、金額、通貨。 */
function AddCost({
  currencies,
  onAdd,
}: {
  currencies: string[];
  onAdd: (label: string, cost: Money) => Promise<boolean>;
}) {
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(currencies[0]);
  const [busy, setBusy] = useState(false);
  const value = Number(amount.replace(/[,，]/g, ""));
  const valid =
    label.trim().length > 0 && amount.trim() !== "" && Number.isFinite(value) && value >= 0;

  return (
    <form
      className="mt-4 grid gap-2 print:hidden"
      aria-label="費用を追加"
      onSubmit={async (event) => {
        event.preventDefault();
        if (!valid || busy) return;
        setBusy(true);
        const ok = await onAdd(label.trim(), { amount: value, currency });
        setBusy(false);
        if (ok) {
          setLabel("");
          setAmount("");
        }
      }}
    >
      <label className={FIELD}>
        <span className="sr-only">追加する費用の項目</span>
        <input
          type="text"
          value={label}
          maxLength={LABEL_MAX}
          onChange={(event) => setLabel(event.target.value)}
          placeholder="費用の項目を追加"
          className="w-full min-w-0 bg-transparent py-2 outline-none placeholder:text-ink-2"
        />
      </label>
      <fieldset>
        <legend className="sr-only">通貨</legend>
        <div className="flex flex-wrap gap-2">
          {currencies.map((c) => {
            const { symbol, name } = currencyParts(c);
            return (
              <label
                key={c}
                className="hit relative inline-flex h-[36px] cursor-pointer items-center gap-1 rounded-full bg-mist px-4 text-sm whitespace-nowrap text-ink-2 hover:bg-mist-2 hover:text-ink has-checked:bg-accent has-checked:text-on-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
              >
                <input
                  type="radio"
                  name="currency"
                  value={c}
                  checked={currency === c}
                  onChange={() => setCurrency(c)}
                  className="sr-only"
                />
                {currency === c && <Check size={14} aria-hidden className="-ml-1" />}
                <span className="num font-bold">{symbol}</span>
                <span className={currency === c ? "font-bold" : undefined}>{name}</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <div className="flex gap-2">
        <label className={`${FIELD} min-w-0 flex-1 gap-2`}>
          <span aria-hidden className="num font-bold whitespace-nowrap text-ink-2">
            {currencyParts(currency).symbol}
          </span>
          <span className="sr-only">金額</span>
          <input
            type="text"
            inputMode="decimal"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            placeholder="金額"
            className="num w-full min-w-0 bg-transparent py-2 text-right outline-none placeholder:text-ink-2"
          />
        </label>
        <button
          type="submit"
          disabled={!valid || busy}
          className="inline-flex min-h-tap shrink-0 items-center gap-1 rounded-full bg-ink px-4 text-sm font-bold text-paper disabled:bg-mist disabled:text-ink-2"
        >
          <Plus size={16} aria-hidden />
          追加
        </button>
      </div>
    </form>
  );
}
