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
    data: { url: typeof payload.url === "string" ? payload.url : "/" },
  };

  const title = typeof payload.title === "string" ? payload.title : "تحديث الطلب";
  event.waitUntil(self.registration.showNotification(title, options));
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
