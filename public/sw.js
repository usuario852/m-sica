// Service worker: navegación offline, avisos push y caché stale-while-revalidate para portadas y medios públicos. No cachea datos privados.
const OFFLINE = "/offline.html";
const MEDIA_CACHE = "musica-media-v1";
const OFFLINE_CACHE = "musica-offline-v1";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(OFFLINE_CACHE).then((c) => c.add(OFFLINE)));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;

  // 1. Navegación: si falla la red, mostrar offline.html
  if (req.mode === "navigate") {
    e.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
    return;
  }

  // 2. Portadas y medios públicos: estrategia stale-while-revalidate
  const isImage = req.destination === "image" || /\.(png|jpg|jpeg|webp|svg)(\?.*)?$/i.test(req.url);
  const isMediaHost = /i\.scdn\.co|dzcdn\.net|archive\.org/i.test(req.url);

  if (isImage || isMediaHost) {
    e.respondWith(
      caches.open(MEDIA_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          const fetchPromise = fetch(req)
            .then((networkRes) => {
              if (networkRes && networkRes.status === 200) {
                cache.put(req, networkRes.clone());
              }
              return networkRes;
            })
            .catch(() => cached);
          return cached || fetchPromise;
        }),
      ),
    );
  }
});

self.addEventListener("push", (e) => {
  let d = {};
  try {
    d = e.data ? e.data.json() : {};
  } catch {
    d = { title: "musica", body: e.data ? e.data.text() : "" };
  }
  e.waitUntil(
    self.registration.showNotification(d.title || "musica", {
      body: d.body || "",
      tag: d.tag,
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { url: d.url || "/" },
    }),
  );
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
