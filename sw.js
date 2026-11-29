// Talk-IT – service worker: lets the app work offline and start instantly.
//
// Strategy "stale-while-revalidate": cached files are served right away for instant startup,
// while a background fetch (with AbortController timeout) refreshes the cache for next time.
// Offline HTML fallback (index.html) is strictly limited to navigation requests – never for
// scripts or JSON data files.
//
// When you add a new runtime file to the app, add it to FILES below and bump CACHE.

const CACHE = "talk-it-v9";
const NETWORK_TIMEOUT = 4000;  // ms – abort hanging network fetches cleanly

const FILES = [
  "./",
  "index.html",
  "style.css",
  "manifest.json",
  "util.js",
  "progress.js",
  "rules.js",
  "journey.js",
  "cards.js",
  "audio.js",
  "swipe.js",
  "round.js",
  "spot.js",
  "quiz.js",
  "drills.js",
  "grammar.js",
  "listen.js",
  "speak.js",
  "level.js",
  "stats.js",
  "browser.js",
  "backup.js",
  "app.js",
  "data/vocab.json",
  "data/vocab-2.json",
  "data/vocab-3.json",
  "data/sentences.json",
  "data/gaps.json",
  "data/grammar.json",
  "data/dialogues.json",
  "data/core.json",
  "data/verbs.json",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
];

// Install: precache all app files, then activate immediately.
self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting())
  );
});

// Activate: remove caches from older versions and take control.
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

// Fetch with AbortController timeout so slow connections do not hang background updates.
function fetchWithTimeout(url) {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), NETWORK_TIMEOUT) : null;
  const options = controller ? { cache: "no-cache", signal: controller.signal } : { cache: "no-cache" };
  return fetch(url, options).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  url.search = "";  // "index.html?x=1" and "index.html" map to the same cached asset

  const cacheKey = url.href;
  const isNavigate = request.mode === "navigate";

  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(cacheKey, { ignoreSearch: true }).then((cached) => {
        const networkUpdate = fetchWithTimeout(cacheKey)
          .then((response) => {
            if (response && response.ok) {
              return cache.put(cacheKey, response.clone()).then(() => response);
            }
            return response;
          })
          .catch(() => null);

        if (cached) {
          event.waitUntil(networkUpdate);
          return cached;
        }

        return networkUpdate.then((response) => {
          if (response) return response;
          if (isNavigate) {
            return cache.match("index.html").then((shell) => shell || new Response("Offline", { status: 503 }));
          }
          return new Response("Offline", { status: 503, statusText: "Offline" });
        });
      })
    )
  );
});
