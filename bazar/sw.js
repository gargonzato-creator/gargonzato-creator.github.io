// Bazar Ita Kua. Red primero; la copia queda por si no hay señal.
const VERSION = "bazar-v3";
const LOCAL = [
  "./",
  "./index.html",
  "./app.js",
  "./db.js",
  "./formulas.js",
  "./importar.js",
  "./config.js",
  "./styles.css",
  "./manifest.webmanifest",
  "./logo.png",
  "./icon-180.png",
  "./icon-192.png",
  "./icon-512.png",
  "./icon-maskable-192.png",
  "./icon-maskable-512.png",
  "./vendor/xlsx.full.min.js",
  "./Pedidos_ItaKua.xlsx",
];
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await Promise.all(LOCAL.map((u) => fetch(u, { cache: "no-store" }).then((r) => r.ok && c.put(u, r)).catch(() => {})));
  })());
});
self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith("bazar-") && k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener("message", (e) => { if (e.data === "skipWaiting") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const mismo = url.origin === self.location.origin;
  const sdk = url.hostname === "www.gstatic.com" && url.pathname.indexOf("/firebasejs/11.10.0/") === 0;
  if (!mismo && !sdk) return;
  if (mismo && !url.pathname.startsWith(new URL("./", self.location).pathname)) return;
  if (url.pathname.startsWith("/__/")) return;
  if (sdk) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      const cp = res.clone();
      caches.open(VERSION).then((c) => c.put(req, cp));
      return res;
    })));
    return;
  }
  e.respondWith(fetch(req, { cache: "no-store" }).then((res) => {
    if (res.ok) {
      const cp = res.clone();
      caches.open(VERSION).then((c) => c.put(req, cp));
    }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || (req.mode === "navigate" ? caches.match("./index.html") : undefined)).then((r) => r || Response.error())));
});
