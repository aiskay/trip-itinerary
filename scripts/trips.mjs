// Finds trips. Every trip lives at trips/<repo>/<slug>/trip.ts:
//   trips/examples/  public, in this repository (the sample trip; also the template for a trip repository)
//   trips/<name>/    a private trip repository cloned here (gitignored), e.g. trips/plans for aiskay/trip-plans
// Slugs must be unique across all of them, so commands take the slug alone.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";

export const ROOT = resolve(import.meta.dirname, "..");
const TRIPS = join(ROOT, "trips");

/** The trip that commands use when no slug is given. */
export const DEFAULT_TRIP = "sample";

const dirs = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter((d) => d.isDirectory() && !d.name.startsWith("."))
        .map((d) => d.name)
    : [];

/** @returns {Map<string, string>} slug → absolute trip folder. Throws when a slug appears twice. */
export function findTrips() {
  const trips = new Map();
  for (const repo of dirs(TRIPS)) {
    for (const slug of dirs(join(TRIPS, repo))) {
      const dir = join(TRIPS, repo, slug);
      if (!existsSync(join(dir, "trip.ts"))) continue;
      if (trips.has(slug)) {
        throw new Error(
          `slug "${slug}" is in both ${rel(trips.get(slug))} and ${rel(dir)}. Rename one of them.`,
        );
      }
      trips.set(slug, dir);
    }
  }
  return trips;
}

/** Absolute folder of one trip, or undefined when there is no such slug. */
export function tripDir(slug) {
  return findTrips().get(slug);
}

/** Absolute folder a trip is built into: dist/<slug>/, the folder that is dropped or deployed. */
export function distDir(slug) {
  return join(ROOT, "dist", slug);
}

/** Path relative to the repository root, for messages. */
export function rel(path) {
  return relative(ROOT, path);
}

/** Runs a command in the repository root. Exits with its status when it fails. */
export function run(bin, args, env = process.env) {
  const r = spawnSync(bin, args, { stdio: "inherit", cwd: ROOT, env });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
