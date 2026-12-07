import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import type { Plugin } from "vite-plus";

/**
 * Emits sw.js next to index.html. It precaches the app shell (HTML, JS, CSS) so the
 * itinerary opens without a connection after one online visit. Photos and font subsets
 * are cached as they are viewed rather than all up front, to keep the first visit light.
 */
export function offline(): Plugin {
  return {
    name: "shiori-offline",
    apply: "build",
    enforce: "post",
    generateBundle: {
      order: "post",
      handler(_, bundle) {
        const shell = Object.keys(bundle)
          .filter((file) => /\.(m?js|css)$/.test(file))
          .sort();
        const html = bundle["index.html"];
        const htmlSource = html?.type === "asset" ? String(html.source) : "";
        const version = createHash("sha256")
          .update(shell.join("\n"))
          .update(htmlSource)
          .digest("hex")
          .slice(0, 12);
        const precache = ["./", "./favicon.svg", ...shell.map((file) => `./${file}`)];
        const source = readFileSync(new URL("./sw-template.js", import.meta.url), "utf8")
          .replace("__VERSION__", version)
          .replace("__PRECACHE__", JSON.stringify(precache));
        this.emitFile({ type: "asset", fileName: "sw.js", source });
      },
    },
  };
}
