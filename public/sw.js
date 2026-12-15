const CACHE_NAME = "fel-sekka-pwa-v3";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        cache.addAll([
          "/manifest.json",
          "/offline.html",
          "/",
          "/icon-192.png",
          "/icon-512.png",
          "/apple-touch-icon.png",
        ]),
      )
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
            .filter((key) => key.startsWith("fel-sekka-pwa-") && key !== CACHE_NAME)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    const publicPages = new Set(["/", "/areas"]);
    if (!publicPages.has(url.pathname)) return;

    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(request, response.clone());
          }
          return response;
        })
        .catch(async () => {
          const cachedPage =
            (await caches.match(request)) ??
            (await caches.match(url.pathname)) ??
            (await caches.match("/offline.html"));
          return (
            cachedPage ??
            new Response("أنت غير متصل بالإنترنت.", {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" },
            })
          );
        }),
    );
    return;
  }

  if (
    url.pathname.startsWith("/_next/static/") ||
    /\.(?:png|svg|ico|webp|jpe?g|woff2?)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then(async (response) => {
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(request, response.clone());
          }
          return response;
        });
      }),
    );
  }
});

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let payload;
  try {
    payload = event.data.json();
  } catch {
    return;
  }
  if (typeof payload !== "object" || payload === null) return;

  const tag =
    payload.eventId
      ? `fel-sekka-${payload.eventId}`
      : "fel-sekka-order-update";
  const options = {
    body: typeof payload.body === "string" ? payload.body : "",
    tag,
    renotify: false,
    icon: "/icon-192.png",
    badge: "/icon-192.png",
    data: {
      url: typeof payload.url === "string" ? payload.url : "/courier",
      orderId: typeof payload.orderId === "string" ? payload.orderId : null,
    },
  };

  const title = typeof payload.title === "string" ? payload.title : "تحديث الطلب";
  event.waitUntil(
    Promise.all([
      self.registration.showNotification(title, options),
      typeof payload.orderId === "string"
        ? self.clients
            .matchAll({ type: "window", includeUncontrolled: true })
            .then((clients) =>
              Promise.all(
                clients.map((client) =>
                  client.postMessage({
                    type: "NEW_ORDER",
                    orderId: payload.orderId,
                  }),
                ),
              ),
            )
        : Promise.resolve(),
    ]),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  let destination = self.location.origin;
  try {
    const url = new URL(event.notification.data?.url || "/", self.location.origin);
    if (
      url.origin === self.location.origin &&
      (url.protocol === "https:" || url.protocol === "http:")
    ) {
      destination = url.href;
    }
  } catch {
    destination = self.location.origin;
  }
  event.waitUntil(self.clients.openWindow(destination));
});
