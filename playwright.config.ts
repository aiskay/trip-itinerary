import { defineConfig } from "@playwright/test";
import { DEFAULT_TRIP, distDir, rel } from "./scripts/trips.mjs";

// Tests run against the production build in dist/<trip>/ (`vp run e2e <slug>` builds first).
// Port 4174, apart from `vp run preview` (4173), so a preview of another trip is never reused.
const trip = process.env.TRIP ?? DEFAULT_TRIP;
const port = 4174;

const mobile = { isMobile: true, hasTouch: true, deviceScaleFactor: 2 };

export default defineConfig({
  testDir: "tests",
  outputDir: "test-results",
  fullyParallel: true,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${port}/`,
    locale: "ja-JP",
    trace: "retain-on-failure",
  },
  webServer: {
    // --bypass-lock: Vite+ allows one preview per project; this lets tests run beside `vp run preview`.
    command: `vp preview --outDir ${rel(distDir(trip))} --port ${port} --strictPort --bypass-lock`,
    url: `http://localhost:${port}/`,
    reuseExistingServer: false,
  },
  // The four widths from the definition of done in CLAUDE.md.
  projects: [
    { name: "360", use: { viewport: { width: 360, height: 780 }, ...mobile } },
    { name: "390", use: { viewport: { width: 390, height: 844 }, ...mobile } },
    { name: "768", use: { viewport: { width: 768, height: 1024 }, hasTouch: true } },
    { name: "1440", use: { viewport: { width: 1440, height: 900 } } },
  ],
});
