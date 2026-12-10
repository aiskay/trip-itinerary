// Service worker template. plugins/offline.ts fills in VERSION and PRECACHE at build time.
const VERSION = "__VERSION__";
const PRECACHE = __PRECACHE__;
const CACHE = `shiori-${VERSION}`;
// Map tiles, fonts for map labels and the tile index from OpenFreeMap. Kept across app
// versions so that areas viewed once stay available offline for the whole trip.
const MAP_CACHE = "shiori-map";
const MAP_HOST = "tiles.openfreemap.org";
// Module scripts are requested with an Origin header that the precache requests lacked;
// servers that answer with `Vary: Origin` would otherwise never match.
const MATCH = { ignoreVary: true };

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("shiori-") && key !== CACHE && key !== MAP_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

function remember(request, response, cacheName = CACHE) {
  if (response.ok) {
    const copy = response.clone();
    caches.open(cacheName).then((cache) => cache.put(request, copy));
  }
  return response;
}

function mapRequest(event, url) {
  const { request } = event;
  if (/\.(pbf|png|json)$/.test(url.pathname)) {
    // Tiles and glyphs live under versioned paths: the cached copy is always right.
    event.respondWith(
      caches
        .match(request, MATCH)
        .then((hit) => hit ?? fetch(request).then((r) => remember(request, r, MAP_CACHE))),
    );
  } else {
    // The tile index points at the newest tile set: network first, cached copy offline.
    event.respondWith(
      fetch(request)
        .then((r) => remember(request, r, MAP_CACHE))
        .catch(() => caches.match(request, MATCH)),
    );
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.hostname === MAP_HOST) return mapRequest(event, url);
  if (url.origin !== self.location.origin) return;
  // The shared lists (costs and vouchers, in the Worker's Durable Objects) must always come from the
  // network; the page keeps its own copy.
  if (url.pathname.includes("/api/")) return;

  if (request.mode === "navigate") {
    // The page itself: network first so edits show up, cached copy when offline.
    event.respondWith(
      fetch(request)
        .then((response) => remember("./", response))
        .catch(() => caches.match("./", MATCH)),
    );
    return;
  }

  // Hashed scripts, styles, photos and font subsets never change under the same URL.
  event.respondWith(
    caches
      .match(request, MATCH)
      .then((hit) => hit ?? fetch(request).then((response) => remember(request, response))),
  );
});
