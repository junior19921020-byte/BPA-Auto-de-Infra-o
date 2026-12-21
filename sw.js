/* Service Worker — cache do app shell para operação offline em campo. */
const CACHE = "bpa-aie-v1";
const SHELL = [
  "./",
  "./index.html",
  "./css/styles.css",
  "./js/municipios.js",
  "./js/legislation.js",
  "./js/db.js",
  "./js/app.js",
  "./manifest.webmanifest",
  "./assets/brasao.svg"
];

self.addEventListener("install", (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(SHELL);
    // Brasão oficial é opcional (pode ainda não ter sido adicionado ao projeto)
    try { await c.add("./assets/brasao.png"); } catch { /* usa SVG provisório */ }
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

// Stale-while-revalidate para GET (inclui fontes do Google quando disponíveis)
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(req, { ignoreSearch: req.mode === "navigate" });
    const network = fetch(req).then((res) => {
      if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone());
      return res;
    }).catch(() => null);
    if (cached) { e.waitUntil(network); return cached; }
    const res = await network;
    if (res) return res;
    if (req.mode === "navigate") return (await cache.match("./index.html")) || Response.error();
    return Response.error();
  })());
});
