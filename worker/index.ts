import { applyOp, EMPTY_EDITS, isEdits, isOp, type CostEdits } from "../src/lib/cost-edits";
import { signedIn, type AccessEnv } from "./access";
import { json, type DurableObjectNamespace, type DurableObjectState } from "./types";

export { VoucherStore } from "./vouchers";

/*
 * 費用とバウチャー・QR を同行者全員で共有するための Worker。しおりの静的ファイルはそのまま配信し、
 * `/api/costs` と `/api/vouchers` だけをここで受ける（wrangler.jsonc の run_worker_first）。
 * 一覧は Durable Object 1 つに、旅のデータとの差分（CostEdits）として置く。
 * Durable Object は 1 か所で順に処理するので、続けて編集しても前の編集が消えない
 * （KV は読み出しが最大 60 秒古く、続けて書くと前の編集を上書きした）。
 * 費用は URL を知っていればだれでも読み書きできる。バウチャーは Cloudflare Access のサインインを
 * 確かめたときだけ扱う（worker/vouchers.ts、worker/access.ts）。
 */

type Env = AccessEnv & {
  ASSETS: { fetch(request: Request): Promise<Response> };
  COSTS: DurableObjectNamespace;
  VOUCHERS: DurableObjectNamespace;
};

const KEY = "edits";
const BODY_MAX = 4096;

/** The one shared list. Holds it in memory and writes every change through to storage. */
export class CostStore {
  private edits: CostEdits = EMPTY_EDITS;
  private state: DurableObjectState;

  constructor(state: DurableObjectState) {
    this.state = state;
    void state.blockConcurrencyWhile(async () => {
      const stored = await state.storage.get<unknown>(KEY);
      if (isEdits(stored)) this.edits = stored;
    });
  }

  async fetch(request: Request): Promise<Response> {
    if (request.method === "GET") return json(this.edits);
    let op: unknown;
    try {
      op = await request.json();
    } catch {
      return json({ error: "json" }, 400);
    }
    if (!isOp(op)) return json({ error: "op" }, 400);
    // Read and modify with no await in between, so requests cannot interleave here.
    const next = applyOp(this.edits, op);
    if (next !== this.edits) {
      this.edits = next;
      await this.state.storage.put(KEY, next);
    }
    return json(next);
  }
}

/** Only the page itself may write: a browser on another site sends its own Origin. */
function sameOrigin(request: Request, url: URL) {
  const origin = request.headers.get("origin");
  return !origin || origin === url.origin;
}

/**
 * Vouchers and QR codes open doors, so they are served only behind Cloudflare Access.
 * Without a verified sign-in the answer is 403 and the page keeps them on the device instead.
 */
async function vouchers(request: Request, env: Env, url: URL): Promise<Response> {
  if (!(await signedIn(request, env))) return json({ error: "access" }, 403);
  if (request.method !== "GET" && !sameOrigin(request, url)) return json({ error: "origin" }, 403);
  return env.VOUCHERS.get(env.VOUCHERS.idFromName("vouchers")).fetch(request);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/vouchers" || url.pathname.startsWith("/api/vouchers/")) {
      return vouchers(request, env, url);
    }
    if (url.pathname !== "/api/costs") return env.ASSETS.fetch(request);
    const store = env.COSTS.get(env.COSTS.idFromName("costs"));

    if (request.method === "GET") return store.fetch(new Request(url, { method: "GET" }));
    if (request.method !== "POST") return json({ error: "method" }, 405, { allow: "GET, POST" });

    if (!sameOrigin(request, url)) return json({ error: "origin" }, 403);
    const text = await request.text();
    if (text.length > BODY_MAX) return json({ error: "too large" }, 413);
    return store.fetch(new Request(url, { method: "POST", body: text }));
  },
};
