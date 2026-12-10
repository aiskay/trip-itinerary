// Types for scripts/trips.mjs, imported by vite.config.ts and playwright.config.ts.
export declare const ROOT: string;
export declare const DEFAULT_TRIP: string;
export declare function distDir(slug: string): string;
export declare function run(
  bin: string,
  args: string[],
  env?: Record<string, string | undefined>,
): void;
export declare function findTrips(): Map<string, string>;
export declare function tripDir(slug: string): string | undefined;
export declare function rel(path: string): string;
