#!/usr/bin/env node
// Publish one trip as a Worker (static files + /api/costs and /api/vouchers).
// Usage: vp run deploy <slug> [--dry-run]
//
// The shared settings (main, Durable Objects, migrations) come from wrangler.jsonc. The per-trip
// settings come from trips/<repo>/<slug>/deploy.jsonc, which lives in the trip's private repository:
//   name         Worker name (lowercase letters, digits, hyphens). Keep it to keep the shared costs.
//   workers_dev  true: publish at <name>.<subdomain>.workers.dev. false: no workers.dev URL.
//   routes       optional, custom domains (wrangler's `routes`).
//   vars         optional, only ACCESS_TEAM_DOMAIN and ACCESS_AUD (from the Cloudflare Access app).
// Who may open the site is set in the Cloudflare dashboard (Access), not here.
//
// Credentials come from CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID (or `wrangler login`).
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ROOT, rel, tripDir } from "./trips.mjs";

// Major version pinned; docs/deploy-cloudflare-drop.md needs 4.102.0 or later.
const WRANGLER = "wrangler@4";
const ALLOWED_KEYS = ["name", "workers_dev", "routes", "vars"];
const ALLOWED_VARS = ["ACCESS_TEAM_DOMAIN", "ACCESS_AUD"];

const args = process.argv.slice(2);
const dryRun = args.includes("--dry-run");
const slug = args.find((a) => !a.startsWith("-"));
if (!slug) fail("Usage: vp run deploy <slug> [--dry-run]");

const dir = tripDir(slug);
if (!dir) fail(`trips/<repo>/${slug}/trip.ts がない`);
const deployFile = join(dir, "deploy.jsonc");
if (!existsSync(deployFile)) fail(`${rel(deployFile)} がない。公開しない旅には置かない`);

const trip = parseJsonc(readFileSync(deployFile, "utf8"), rel(deployFile));
validate(trip, rel(deployFile));

run("vp", ["run", "build", slug]);
run("vp", ["run", "check-dist", slug]);

const base = parseJsonc(readFileSync(join(ROOT, "wrangler.jsonc"), "utf8"), "wrangler.jsonc");
const config = {
  ...base,
  name: trip.name,
  main: resolve(ROOT, base.main),
  workers_dev: trip.workers_dev,
  // Version preview URLs are a separate setting from workers_dev. Trips publish main only, so
  // keep them off and leave no second URL open when workers_dev is false.
  preview_urls: false,
  ...(trip.routes ? { routes: trip.routes } : {}),
  assets: { ...base.assets, directory: join(ROOT, "dist", slug) },
  vars: { ...base.vars, ...trip.vars },
};

const outDir = join(ROOT, ".wrangler", "deploy");
mkdirSync(outDir, { recursive: true });
const configFile = join(outDir, `${slug}.json`);
writeFileSync(configFile, `${JSON.stringify(config, null, 2)}\n`);
console.log(`${rel(configFile)} を書き出した（${trip.name}、workers_dev: ${trip.workers_dev}）`);

// `vp dlx` takes -c for itself, so pass --config in full.
const deployArgs = ["dlx", WRANGLER, "deploy", "--config", configFile];
if (dryRun) deployArgs.push("--dry-run", "--outdir", join(outDir, `${slug}-bundle`));
run("vp", deployArgs);

function validate(value, label) {
  const problems = [];
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    fail(`${label}: オブジェクトで書く`);
  }
  for (const key of Object.keys(value)) {
    if (!ALLOWED_KEYS.includes(key))
      problems.push(`使えないキー "${key}"（${ALLOWED_KEYS.join(", ")} だけ）`);
  }
  if (typeof value.name !== "string" || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(value.name)) {
    problems.push(`name は半角英小文字・数字・ハイフン（例: "shiori-${slug}"）`);
  }
  if (typeof value.workers_dev !== "boolean") {
    problems.push("workers_dev は true か false（false で workers.dev の URL を閉じる）");
  }
  if (value.routes !== undefined && !Array.isArray(value.routes)) problems.push("routes は配列");
  if (value.vars !== undefined) {
    if (typeof value.vars !== "object" || value.vars === null) problems.push("vars はオブジェクト");
    else {
      for (const [key, v] of Object.entries(value.vars)) {
        if (!ALLOWED_VARS.includes(key)) problems.push(`vars に使えないキー "${key}"`);
        if (typeof v !== "string") problems.push(`vars.${key} は文字列`);
      }
    }
  }
  if (problems.length > 0) fail(problems.map((p) => `${label}: ${p}`).join("\n"));
}

/** JSON with // and /* comments and trailing commas (the format of wrangler.jsonc). */
function parseJsonc(text, label) {
  // Calls onChar for every character outside strings; strings are copied as they are.
  const scan = (input, onChar) => {
    let out = "";
    for (let i = 0; i < input.length; i++) {
      if (input[i] === '"') {
        let j = i + 1;
        while (j < input.length && input[j] !== '"') j += input[j] === "\\" ? 2 : 1;
        out += input.slice(i, j + 1);
        i = j;
      } else {
        const [emit, next] = onChar(input, i);
        out += emit;
        i = next;
      }
    }
    return out;
  };
  const noComments = scan(text, (s, i) => {
    if (s[i] === "/" && s[i + 1] === "/") {
      const end = s.indexOf("\n", i);
      return ["\n", end === -1 ? s.length : end];
    }
    if (s[i] === "/" && s[i + 1] === "*") {
      const end = s.indexOf("*/", i + 2);
      return [" ", end === -1 ? s.length : end + 1];
    }
    return [s[i], i];
  });
  const noTrailingCommas = scan(noComments, (s, i) => {
    if (s[i] === ",") {
      const rest = s.slice(i + 1).trimStart();
      if (rest.startsWith("}") || rest.startsWith("]")) return ["", i];
    }
    return [s[i], i];
  });
  try {
    return JSON.parse(noTrailingCommas);
  } catch (error) {
    fail(`${label} を読めない: ${error.message}`);
  }
}

function run(bin, binArgs) {
  const r = spawnSync(bin, binArgs, { stdio: "inherit", cwd: ROOT, env: process.env });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

function fail(message) {
  console.error(message);
  process.exit(1);
}
