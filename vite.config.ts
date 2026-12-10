import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { imagetools } from "vite-imagetools";
import { defineConfig, lazyPlugins } from "vite-plus";
import { woff2Only } from "./plugins/fonts.ts";
import { offline } from "./plugins/offline.ts";
import { DEFAULT_TRIP, distDir, rel, tripDir as findTripDir } from "./scripts/trips.mjs";

// Which trip to build: set by scripts/trip.mjs (`vp run dev <slug>`). Defaults to the sample.
// The folder is trips/<repo>/<slug>/ (scripts/trips.mjs).
const trip = process.env.TRIP ?? DEFAULT_TRIP;
const tripDir = findTripDir(trip);
if (!tripDir) {
  throw new Error(`trips/<repo>/${trip}/trip.ts not found`);
}

export default defineConfig({
  // Relative URLs so dist/<slug>/ works wherever it is dropped.
  base: "./",
  resolve: {
    alias: { "@trip": tripDir, "@shiori": resolve(import.meta.dirname, "src") },
  },
  build: {
    outDir: rel(distDir(trip)),
    emptyOutDir: true,
    // The map chunk (MapLibre, about 1.1 MB) loads only when a map is shown.
    chunkSizeWarningLimit: 1200,
  },
  preview: {
    port: 4173,
  },
  plugins: lazyPlugins(() => [
    react(),
    tailwindcss(),
    imagetools({
      // `import photo from "./x.jpg?photo"` → responsive AVIF sources with a JPEG fallback.
      defaultDirectives: (url) =>
        url.searchParams.has("photo")
          ? new URLSearchParams({
              w: "480;800;1200",
              format: "avif;jpg",
              as: "picture",
            })
          : new URLSearchParams(),
    }),
    woff2Only(),
    offline(),
  ]),
  fmt: {
    ignorePatterns: ["dist/**", "artifacts/**", "test-results/**", "playwright-report/**"],
  },
  lint: {
    plugins: ["react", "typescript", "oxc"],
    rules: {
      "react/rules-of-hooks": "error",
      "react/only-export-components": ["warn", { allowConstantExport: true }],
      "vite-plus/prefer-vite-plus-imports": "error",
    },
    ignorePatterns: ["dist/**", "plugins/sw-template.js"],
    options: { typeAware: true, typeCheck: true },
    jsPlugins: [{ name: "vite-plus", specifier: "vite-plus/oxlint-plugin" }],
  },
});
