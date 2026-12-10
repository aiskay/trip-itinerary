import {
  cleanText,
  isFileType,
  isVoucherList,
  isVoucherUrl,
  newVoucherBase,
  VOUCHER_FILE_MAX,
  VOUCHER_LABEL_MAX,
  VOUCHER_NAME_MAX,
  VOUCHERS_MAX,
  type VoucherMeta,
} from "../src/lib/voucher-meta";
import type { DurableObjectState } from "./types";
import { json } from "./types";

/*
 * バウチャー・QR を置く Durable Object。一覧（メタ情報）を 1 つのキーに、ファイルを 1 MiB ごとの
 * 断片に分けて置く（Durable Object の 1 つの値は 2 MiB まで）。
 * ここに届くのは、Cloudflare Access のサインインを確かめたリクエストだけ（worker/index.ts）。
 *
 *   GET    /api/vouchers              一覧
 *   POST   /api/vouchers              リンクを追加（JSON: booking, label, url）
 *   POST   /api/vouchers/file?booking=&label=&name=   ファイルを追加（本文がファイル、Content-Type が種類）
 *   GET    /api/vouchers/<id>/file    ファイル
 *   DELETE /api/vouchers/<id>         削除
 */

const LIST = "list";
const CHUNK = 1024 * 1024;
/** Keys of a file's chunks, in order (at most 8: the file is at most 8 MiB). */
const chunkKeys = (id: string, size: number) =>
  Array.from({ length: Math.ceil(size / CHUNK) }, (_, i) => `chunk:${id}:${i}`);

export class VoucherStore {
  private list: VoucherMeta[] = [];
  private state: DurableObjectState;

  constructor(state: DurableObjectState) {
    this.state = state;
    void state.blockConcurrencyWhile(async () => {
      const stored = await state.storage.get<unknown>(LIST);
      if (isVoucherList(stored)) this.list = stored;
    });
  }

  private async saveList(next: VoucherMeta[]) {
    this.list = next;
    await this.state.storage.put(LIST, next);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const parts = url.pathname
      .replace(/^\/api\/vouchers\/?/, "")
      .split("/")
      .filter(Boolean);

    if (request.method === "GET" && parts.length === 0) return json(this.list);
    if (request.method === "GET" && parts.length === 2 && parts[1] === "file") {
      return this.file(parts[0]);
    }
    if (request.method === "DELETE" && parts.length === 1) return this.remove(parts[0]);
    if (request.method === "POST" && parts.length === 0) return this.addLink(request);
    if (request.method === "POST" && parts[0] === "file") return this.addFile(request, url);
    return json({ error: "not found" }, 404);
  }

  private meta(booking: unknown, label: unknown) {
    const b = cleanText(booking, VOUCHER_LABEL_MAX);
    const l = cleanText(label, VOUCHER_LABEL_MAX);
    if (!b || !l || this.list.length >= VOUCHERS_MAX) return undefined;
    return newVoucherBase(b, l);
  }

  private async addLink(request: Request) {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return json({ error: "json" }, 400);
    }
    const base = this.meta(body.booking, body.label);
    if (!base || !isVoucherUrl(body.url)) return json({ error: "input" }, 400);
    await this.saveList([...this.list, { ...base, kind: "link", url: body.url }]);
    return json(this.list);
  }

  private async addFile(request: Request, url: URL) {
    const type = request.headers.get("content-type")?.split(";")[0].trim();
    const name = cleanText(url.searchParams.get("name"), VOUCHER_NAME_MAX);
    const base = this.meta(url.searchParams.get("booking"), url.searchParams.get("label"));
    if (!base || !name || !isFileType(type)) return json({ error: "input" }, 400);
    const length = Number(request.headers.get("content-length") ?? "0");
    if (length > VOUCHER_FILE_MAX) return json({ error: "too large" }, 413);
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.length === 0 || bytes.length > VOUCHER_FILE_MAX) {
      return json({ error: "size" }, 413);
    }
    // slice, not subarray: a view would be stored with its whole buffer.
    const chunks = chunkKeys(base.id, bytes.length).map(
      (key, i) => [key, bytes.slice(i * CHUNK, (i + 1) * CHUNK)] as const,
    );
    await this.state.storage.put(Object.fromEntries(chunks));
    await this.saveList([...this.list, { ...base, kind: "file", name, type, size: bytes.length }]);
    return json(this.list);
  }

  private async file(id: string) {
    const meta = this.list.find((v) => v.id === id);
    if (!meta || meta.kind !== "file") return json({ error: "not found" }, 404);
    const keys = chunkKeys(id, meta.size);
    const parts = await this.state.storage.get<Uint8Array>(keys);
    const body = new Uint8Array(meta.size);
    for (const [i, key] of keys.entries()) {
      const part = parts.get(key);
      if (!part) return json({ error: "missing" }, 500);
      body.set(part, i * CHUNK);
    }
    return new Response(body, {
      headers: {
        "content-type": meta.type,
        "cache-control": "private, no-store",
        "content-disposition": `inline; filename*=UTF-8''${encodeURIComponent(meta.name)}`,
        "x-content-type-options": "nosniff",
      },
    });
  }

  private async remove(id: string) {
    const meta = this.list.find((v) => v.id === id);
    if (!meta) return json(this.list);
    await this.saveList(this.list.filter((v) => v.id !== id));
    if (meta.kind === "file") await this.state.storage.delete(chunkKeys(id, meta.size));
    return json(this.list);
  }
}
