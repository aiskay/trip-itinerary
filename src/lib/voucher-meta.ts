import { isObject } from "./guards";

/*
 * バウチャー・QR の一覧の形と入力チェック。画面と Worker（worker/vouchers.ts）の両方で使う。
 * 予約（フライト・ホテル・観光）の id ごとに、リンクかファイル（画像・PDF）を付ける。
 */

export type VoucherMeta = {
  id: string;
  /** Id of the flight, stay or reservation it belongs to. */
  booking: string;
  label: string;
  addedAt: string;
} & ({ kind: "link"; url: string } | { kind: "file"; name: string; type: string; size: number });

export const VOUCHER_LABEL_MAX = 60;
export const VOUCHER_FILE_MAX = 8 * 1024 * 1024;
export const VOUCHERS_MAX = 100;
export const VOUCHER_NAME_MAX = 200;
const URL_MAX = 2000;

/** Images every phone browser shows, and PDF. (HEIC is not shown outside Safari.) */
export const VOUCHER_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "application/pdf",
];

/** The text, trimmed, when it is a non-blank string of at most `max` characters. */
export const cleanText = (v: unknown, max: number) =>
  typeof v === "string" && v.trim().length > 0 && v.length <= max ? v.trim() : undefined;
const isText = (v: unknown, max: number): v is string => cleanText(v, max) !== undefined;

/** The fields every new voucher starts with, on this device or in the Worker. */
export const newVoucherBase = (booking: string, label: string) => ({
  id: crypto.randomUUID(),
  booking,
  label,
  addedAt: new Date().toISOString(),
});

export function isVoucherUrl(v: unknown): v is string {
  if (!isText(v, URL_MAX)) return false;
  try {
    const url = new URL(v);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function isFileType(v: unknown): v is string {
  return typeof v === "string" && VOUCHER_TYPES.includes(v);
}

export function isVoucherMeta(v: unknown): v is VoucherMeta {
  if (!isObject(v) || !isText(v.id, 64) || !isText(v.booking, VOUCHER_LABEL_MAX)) return false;
  if (!isText(v.label, VOUCHER_LABEL_MAX) || typeof v.addedAt !== "string") return false;
  if (v.kind === "link") return isVoucherUrl(v.url);
  return (
    v.kind === "file" &&
    isText(v.name, VOUCHER_NAME_MAX) &&
    isFileType(v.type) &&
    typeof v.size === "number" &&
    v.size > 0 &&
    v.size <= VOUCHER_FILE_MAX
  );
}

export function isVoucherList(v: unknown): v is VoucherMeta[] {
  return Array.isArray(v) && v.length <= VOUCHERS_MAX && v.every(isVoucherMeta);
}
