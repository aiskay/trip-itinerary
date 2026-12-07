import type { Plugin } from "vite-plus";

/**
 * Fontsource lists a WOFF fallback after every WOFF2 subset. Every browser this site
 * targets reads WOFF2, so drop the fallbacks: it halves the font files in dist/
 * (Cloudflare Drop counts files) without changing what readers download.
 */
export function woff2Only(): Plugin {
  return {
    name: "shiori-woff2-only",
    enforce: "pre",
    transform(code, id) {
      if (!/@fontsource\/.+\.css$/.test(id)) return;
      return code.replace(/,\s*url\([^)]*\.woff\)\s*format\(["']woff["']\)/g, "");
    },
  };
}
