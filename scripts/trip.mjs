#!/usr/bin/env node
// Usage: node scripts/trip.mjs <dev|build|preview|e2e> [slug] [-- extra args]
// Picks the trip under trips/<repo>/<slug>/ (scripts/trips.mjs) and hands its slug to Vite+
// through the TRIP env var.
import { spawnSync } from "node:child_process";
import { ROOT, findTrips } from "./trips.mjs";

const COMMANDS = ["dev", "build", "preview", "e2e"];

const [cmd, slug = "sample", ...rest] = process.argv.slice(2);
const extra = rest[0] === "--" ? rest.slice(1) : rest;

const trips = [...findTrips().keys()];

if (!COMMANDS.includes(cmd) || !trips.includes(slug)) {
  console.error("Usage: vp run <dev|build|preview|e2e> <slug>");
  console.error(`  slug: one of ${trips.join(", ") || "(no trips/<repo>/<slug>/trip.ts yet)"}`);
  process.exit(1);
}

const env = { ...process.env, TRIP: slug };
const run = (bin, args) => {
  const r = spawnSync(bin, args, { stdio: "inherit", cwd: ROOT, env });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

const outDir = `dist/${slug}`;
if (cmd === "dev") run("vp", ["dev", ...extra]);
if (cmd === "build") run("vp", ["build", ...extra]);
if (cmd === "preview") run("vp", ["preview", "--outDir", outDir, ...extra]);
if (cmd === "e2e") {
  // Tests run against the production build, the same files that get dropped.
  run("vp", ["build"]);
  run("vp", ["exec", "playwright", "test", ...extra]);
}
