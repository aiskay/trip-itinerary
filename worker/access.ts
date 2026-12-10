/*
 * Cloudflare Access のサインインを確かめる。バウチャー（QR・予約票）は見せれば使えてしまうので、
 * Access で同行者だけに限った公開先でしか返さない。Access を設定していなければ、何も返さない。
 *
 * Access はサインインした人のリクエストに `Cf-Access-Jwt-Assertion`（JWT）を付ける。
 * その署名をチームの公開鍵で、宛先（AUD）と期限とともに確かめる。
 * https://developers.cloudflare.com/cloudflare-one/identity/authorization-cookie/validating-json/
 */
import { isObject } from "../src/lib/guards";

export type AccessEnv = {
  /** e.g. "https://<team>.cloudflareaccess.com" */
  ACCESS_TEAM_DOMAIN?: string;
  /** The application's Audience (AUD) tag. */
  ACCESS_AUD?: string;
  /** "1" only with `wrangler dev --var ACCESS_DEV_BYPASS:1`, and only on localhost. */
  ACCESS_DEV_BYPASS?: string;
};

type Jwk = JsonWebKey & { kid?: string };

/** The team's key list, kept for an hour, and the keys imported from it so far. */
type KeySet = { team: string; at: number; list: Jwk[]; imported: Map<Jwk, Promise<CryptoKey>> };

let keys: KeySet | undefined;

async function publicKeys(team: string): Promise<KeySet | undefined> {
  if (keys && keys.team === team && Date.now() - keys.at < 60 * 60 * 1000) return keys;
  const response = await fetch(`${team}/cdn-cgi/access/certs`);
  if (!response.ok) return undefined;
  const body = (await response.json()) as { keys?: Jwk[] };
  keys = { team, at: Date.now(), list: body.keys ?? [], imported: new Map() };
  return keys;
}

/** The team's public key with this id. Imported once per key list, not once per request. */
async function publicKey(team: string, kid: unknown) {
  const set = await publicKeys(team);
  const jwk = set?.list.find((k) => k.kid === kid);
  if (!set || !jwk) return undefined;
  let key = set.imported.get(jwk);
  if (!key) {
    key = crypto.subtle.importKey(
      "jwk",
      jwk,
      { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
      false,
      ["verify"],
    );
    set.imported.set(jwk, key);
  }
  return key;
}

function base64url(text: string): Uint8Array<ArrayBuffer> {
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

function decode(part: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(base64url(part)));
    return isObject(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

async function verify(token: string, team: string, aud: string): Promise<boolean> {
  const [h, p, s] = token.split(".");
  if (!h || !p || !s) return false;
  const header = decode(h);
  const payload = decode(p);
  if (!header || !payload || header.alg !== "RS256") return false;

  const audiences = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
  const now = Date.now() / 1000;
  if (!audiences.includes(aud)) return false;
  if (typeof payload.exp !== "number" || payload.exp < now) return false;
  if (typeof payload.nbf === "number" && payload.nbf > now + 60) return false;
  if (payload.iss !== team) return false;

  const key = await publicKey(team, header.kid);
  if (!key) return false;
  return crypto.subtle.verify(
    "RSASSA-PKCS1-v1_5",
    key,
    base64url(s),
    new TextEncoder().encode(`${h}.${p}`),
  );
}

/** Whether the request comes from someone Access let in. False whenever Access is not set up. */
export async function signedIn(request: Request, env: AccessEnv): Promise<boolean> {
  const { hostname } = new URL(request.url);
  if (env.ACCESS_DEV_BYPASS === "1" && (hostname === "localhost" || hostname === "127.0.0.1")) {
    return true;
  }
  const team = env.ACCESS_TEAM_DOMAIN?.replace(/\/+$/, "");
  const aud = env.ACCESS_AUD;
  const token = request.headers.get("cf-access-jwt-assertion");
  if (!team || !aud || !token) return false;
  try {
    return await verify(token, team, aud);
  } catch {
    return false;
  }
}
