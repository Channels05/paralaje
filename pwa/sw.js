// Service worker de Paralaje: deja la app disponible sin internet.
// - La página: primero la red (para recibir actualizaciones) y, si no hay conexión, la copia guardada.
// - Librerías y fuentes (jsDelivr, Google Fonts): de la caché si ya están; si no, se descargan y se guardan.
// - Los modelos de IA ya los guardan transformers.js y la app en la Cache API, así que aquí no se duplican.
const VERSION = "paralaje-v12"; // subir al cambiar el diseño o los íconos
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];
const CDN = ["https://cdn.jsdelivr.net/", "https://fonts.googleapis.com/", "https://fonts.gstatic.com/"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("paralaje-v") && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = req.url;
  if (req.mode === "navigate" || (url.startsWith(self.location.origin) && url.endsWith(".html"))) {
    e.respondWith(
      fetch(req)
        .then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put("./index.html", copy)); return res; })
        .catch(() => caches.match("./index.html"))
    );
    return;
  }
  if (CDN.some((p) => url.startsWith(p)) || url.startsWith(self.location.origin)) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok || res.type === "opaque") { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      }))
    );
  }
});
