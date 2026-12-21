/* Service Worker — cache do app shell para operação offline em campo. */
const CACHE = "bpa-aie-v3";
const SHELL = [
  "./",
  "./index.html",
  "./css/styles.css?v=3",
  "./js/municipios.js",
  "./js/legislation.js",
  "./js/db.js",
  "./js/app.js?v=3",
  "./manifest.webmanifest",
  "./assets/brasao.png?v=3",
  "./assets/brasao.png",
  "./assets/brasao.svg"
];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(SHELL);
    self.skipWaiting();
  })());
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    self.clients.claim();
  })());
});

// Network-first com fallback para cache em requisições GET da mesma origem,
// garantindo que atualizações (como o brasão oficial) apareçam imediatamente online
// sem perder o funcionamento offline em campo.
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const isSameOrigin = new URL(req.url).origin === self.location.origin;

  if (isSameOrigin) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const res = await fetch(req);
        if (res && (res.ok || res.type === "opaque")) {
          cache.put(req, res.clone());
        }
        return res;
      } catch {
        const cached = await cache.match(req, { ignoreSearch: req.mode === "navigate" });
        if (cached) return cached;
        if (req.mode === "navigate") return (await cache.match("./index.html")) || Response.error();
        return Response.error();
      }
    })());
    return;
  }

  // Stale-while-revalidate para recursos externos (ex.: Google Fonts)
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req);
    const network = fetch(req).then((res) => {
      if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    if (cached) { e.waitUntil(network); return cached; }
    return (await network) || Response.error();
  })());
});
