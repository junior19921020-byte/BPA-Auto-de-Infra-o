/* Service Worker — cache do app shell para operação offline em campo. */
const CACHE = "bpa-aie-v34";
const SHELL = [
  "./",
  "./index.html",
  "./baixar.html",
  "./vendor/leaflet/leaflet.css?v=1",
  "./css/styles.css?v=29",
  "./js/biomas-ma.js?v=1",
  "./js/municipios.js?v=3",
  "./js/legislation.js?v=8",
  "./js/db.js",
  "./js/firebase-config.js",
  "./js/cloud.js?v=19",
  "./vendor/leaflet/leaflet.js?v=1",
  "./js/areas-protegidas.js?v=1",
  "./js/mapa-area.js?v=2",
  "./js/app.js?v=30",
  "./data/biomas-ma.json?v=1",
  "./data/areas-protegidas-ma.json?v=1",
  "./manifest.webmanifest",
  "./assets/brasao.png?v=5",
  "./assets/brasao.png",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png"
];

const NO_CACHE_HOSTS = [
  "firestore.googleapis.com",
  "identitytoolkit.googleapis.com",
  "securetoken.googleapis.com",
  "firebase.googleapis.com",
  "firebaseinstallations.googleapis.com",
  "apis.google.com"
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

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Nunca interceptar chamadas de API/autenticação ou iframes de login.
  if (
    NO_CACHE_HOSTS.some((h) => url.hostname === h || url.hostname.endsWith("." + h)) ||
    url.hostname.endsWith(".firebaseapp.com") ||
    url.pathname.startsWith("/__/auth/") ||
    url.pathname.startsWith("/api/")
  ) {
    return;
  }

  const isSameOrigin = url.origin === self.location.origin;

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

  // Stale-while-revalidate para recursos estáticos externos (ex.: Google Fonts e SDK).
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
