import { useEffect, useState } from "react";
import { formatMoney, formatYen, toYen, unitName } from "../lib/money";
import { formatYearDate } from "../lib/time";
import type { Trip } from "../types/trip";
import { BLOCK_TITLE, TAP_LINK, VIEW_SECTION, VIEW_TITLE } from "./classes";
import { Unconfirmed } from "./Marks";

/** 情報: メモ、持ち物、予算。PC では 2 列に分ける。写真の出典は各写真のそばに出す。 */
export function InfoView({ trip }: { trip: Trip }) {
  return (
    <section aria-labelledby="info-heading" className={VIEW_SECTION}>
      <h2 id="info-heading" className={VIEW_TITLE}>
        情報
      </h2>

      <div className="lg:mt-4 lg:grid lg:grid-cols-2 lg:gap-x-12">
        <div>
          {trip.notes && trip.notes.length > 0 && (
            <ul className="mt-8">
              {trip.notes.map((note) => (
                <li key={note.title} className="border-b border-rule py-4 first:pt-0">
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
            <Packing items={trip.packing} storageKey={`shiori:${trip.title}:packing`} />
          )}
        </div>
        <div>{trip.budget && <Budget budget={trip.budget} />}</div>
      </div>
    </section>
  );
}

function Budget({ budget }: { budget: NonNullable<Trip["budget"]> }) {
  const total = budget.items.reduce((sum, item) => sum + (toYen(item.cost, budget.rates) ?? 0), 0);
  return (
    <section className="mt-8" aria-labelledby="budget-heading">
      <h3 id="budget-heading" className={BLOCK_TITLE}>
        予算
      </h3>
      <p className="mt-1 text-sm text-ink-2">{formatYearDate(budget.asOf)}時点のレートで換算。</p>
      <ul className="mt-3 flex flex-wrap gap-2 text-sm">
        {budget.rates.map((rate) => (
          <li key={rate.currency} className="num rounded-full bg-mist px-3 py-1">
            1{unitName(rate.currency)}＝{rate.yen}円
          </li>
        ))}
      </ul>
      <table className="mt-4 w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-ink text-xs text-ink-2">
            <th scope="col" className="py-2 pr-3 font-normal">
              項目
            </th>
            <th scope="col" className="py-2 pr-3 text-right font-normal">
              現地通貨
            </th>
            <th scope="col" className="py-2 text-right font-normal">
              円
            </th>
          </tr>
        </thead>
        <tbody>
          {budget.items.map((item) => {
            const yen = toYen(item.cost, budget.rates);
            return (
              <tr key={item.label} className="border-b border-rule align-top">
                <th scope="row" className="py-2 pr-3 font-normal">
                  {item.label}
                  {item.unconfirmed && (
                    <span className="ml-2">
                      <Unconfirmed />
                    </span>
                  )}
                  {item.note && <span className="block text-sm text-ink-2">{item.note}</span>}
                </th>
                <td className="num py-2 pr-3 text-right whitespace-nowrap">
                  {formatMoney(item.cost)}
                </td>
                <td className="num py-2 text-right font-bold whitespace-nowrap">
                  {yen === undefined ? "—" : formatYen(yen)}
                </td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colSpan={2} className="pt-4 pr-3 text-right font-bold">
              合計
            </th>
            <td className="num pt-4 text-right text-xl font-bold whitespace-nowrap">
              {formatYen(total)}
            </td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}

/** チェック状態はこの端末にだけ保存する（通信なしでも使える）。 */
function Packing({ items, storageKey }: { items: string[]; storageKey: string }) {
  const [checked, setChecked] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(storageKey, JSON.stringify(checked));
  }, [checked, storageKey]);

  const toggle = (item: string) =>
    setChecked((prev) => (prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]));

  return (
    <section className="mt-8" aria-labelledby="packing-heading">
      <h3 id="packing-heading" className={BLOCK_TITLE}>
        持ち物
      </h3>
      <p className="mt-1 text-sm text-ink-2">
        チェック状態はこの端末にのみ保存。
        <span className="num ml-2 font-bold text-ink">
          {checked.filter((c) => items.includes(c)).length}/{items.length}
        </span>
      </p>
      <ul className="mt-3">
        {items.map((item) => {
          const done = checked.includes(item);
          return (
            <li key={item} className="border-b border-rule">
              <label className="flex min-h-tap cursor-pointer items-center gap-3 py-1">
                <input
                  type="checkbox"
                  checked={done}
                  onChange={() => toggle(item)}
                  className="size-[22px] shrink-0 accent-accent"
                />
                <span className={done ? "text-ink-2 line-through" : undefined}>{item}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
