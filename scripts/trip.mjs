#!/usr/bin/env node
// Usage: node scripts/trip.mjs <dev|build|preview|e2e> [slug] [-- extra args]
// Picks the trip under trips/<repo>/<slug>/ (scripts/trips.mjs) and hands its slug to Vite+
// through the TRIP env var.
import { DEFAULT_TRIP, distDir, findTrips, run } from "./trips.mjs";

const COMMANDS = ["dev", "build", "preview", "e2e"];

const [cmd, slug = DEFAULT_TRIP, ...rest] = process.argv.slice(2);
const extra = rest[0] === "--" ? rest.slice(1) : rest;

const trips = [...findTrips().keys()];

if (!COMMANDS.includes(cmd) || !trips.includes(slug)) {
  console.error("Usage: vp run <dev|build|preview|e2e> <slug>");
  console.error(`  slug: one of ${trips.join(", ") || "(no trips/<repo>/<slug>/trip.ts yet)"}`);
  process.exit(1);
}

const env = { ...process.env, TRIP: slug };
if (cmd === "dev") run("vp", ["dev", ...extra], env);
if (cmd === "build") run("vp", ["build", ...extra], env);
if (cmd === "preview") run("vp", ["preview", "--outDir", distDir(slug), ...extra], env);
if (cmd === "e2e") {
  // Tests run against the production build, the same files that get dropped.
  run("vp", ["build"], env);
  run("vp", ["exec", "playwright", "test", ...extra], env);
}
