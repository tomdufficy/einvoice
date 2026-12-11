// Service worker: keeps a copy of the app's own files so it opens without internet.
// It only stores the app's files. Invoices and generated files are never stored or sent.
const CACHE = "einvoice-" + __BUILD__;
const URLS = __URLS__;

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(URLS)));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("einvoice-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "skipWaiting") self.skipWaiting();
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(request, { ignoreSearch: true });
      if (hit) return hit;
      if (request.mode === "navigate" && !request.url.endsWith("/")) {
        const page = await cache.match(request.url + "/");
        if (page) return page;
      }
      return fetch(request);
    }),
  );
});
