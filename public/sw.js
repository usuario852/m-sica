// Service worker mínimo: página sin conexión para navegaciones fallidas y avisos al teléfono. No cachea datos privados.
const OFFLINE = "/offline.html";
self.addEventListener("install", (e) => { e.waitUntil(caches.open("musica-offline-v1").then((c) => c.add(OFFLINE))); self.skipWaiting(); });
// Al actualizarse, borra cachés de versiones anteriores (p. ej. "musica-media-v1") para no servir portadas viejas.
const KEEP = ["musica-offline-v1"];
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
});
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { title: "musica", body: e.data ? e.data.text() : "" }; }
  e.waitUntil(self.registration.showNotification(d.title || "musica", { body: d.body || "", tag: d.tag, icon: "/icon-192.png", badge: "/icon-192.png", data: { url: d.url || "/" } }));
});
/** Solo permite navegar dentro del origen de Música; el payload push nunca decide un host externo. */
function safeNotificationPath(value) {
  if (typeof value !== "string" || value.length > 2048) return "/";
  try {
    const target = new URL(value, self.location.origin);
    if (target.origin !== self.location.origin) return "/";
    return `${target.pathname}${target.search}${target.hash}`;
  } catch {
    return "/";
  }
}

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const path = safeNotificationPath(e.notification.data && e.notification.data.url);
  const url = new URL(path, self.location.origin).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const c of list) { if ("focus" in c) { c.navigate(url); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
