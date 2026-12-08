import type { Money, Rate } from "../types/trip";

/**
 * Prices are written the guidebook way: the symbol set right against the number
 * (S/152, Bs.350, $140), as on local price tags. The name is used where the unit is explained.
 */
const CURRENCIES: Record<string, { symbol: string; name: string }> = {
  JPY: { symbol: "¥", name: "円" },
  PEN: { symbol: "S/", name: "ソル" },
  BOB: { symbol: "Bs.", name: "ボリビアーノ" },
  USD: { symbol: "$", name: "米ドル" },
  EUR: { symbol: "€", name: "ユーロ" },
};

const number = new Intl.NumberFormat("ja-JP", { maximumFractionDigits: 2 });

/** "ソル（S/）" */
export function unitName(currency: string) {
  const c = CURRENCIES[currency];
  return c ? `${c.name}（${c.symbol}）` : currency;
}

/** Symbol and name, for the currency picker: { symbol: "S/", name: "ソル" }. */
export function currencyParts(currency: string) {
  return CURRENCIES[currency] ?? { symbol: currency, name: currency };
}

/** "S/152" / "Bs.350" / "6,080円" */
export function formatMoney({ amount, currency }: Money) {
  if (currency === "JPY") return `${number.format(amount)}円`;
  const symbol = CURRENCIES[currency]?.symbol ?? currency;
  // A code without a symbol ("CLP") keeps a space so it does not run into the digits.
  return CURRENCIES[currency]
    ? `${symbol}${number.format(amount)}`
    : `${symbol}\u00a0${number.format(amount)}`;
}

export function toYen({ amount, currency }: Money, rates: Rate[]) {
  if (currency === "JPY") return amount;
  const rate = rates.find((r) => r.currency === currency);
  return rate ? amount * rate.yen : undefined;
}

/** "約6,080円" — rounded to 10 yen because rates move. */
export function formatYen(yen: number) {
  return `約${number.format(Math.round(yen / 10) * 10)}円`;
}

/** "S/152（約6,080円）", or the local amount alone when there is no rate (or it is already yen). */
export function formatWithYen(money: Money, rates: Rate[]) {
  const yen = toYen(money, rates);
  const local = formatMoney(money);
  return yen === undefined || money.currency === "JPY" ? local : `${local}（${formatYen(yen)}）`;
}
