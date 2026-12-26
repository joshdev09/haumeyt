// Service worker enabling PWA installability and Web Push device notifications.
const DEFAULT_ICON = "/icons/icon-192.png";
const DEFAULT_BADGE = "/icons/icon-192.png";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Pass all requests straight through to the network.
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "HAUmeyt",
    body: "You have a new campus notification.",
    url: "/",
    tag: "haumeyt-general",
    icon: DEFAULT_ICON,
    badge: DEFAULT_BADGE,
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        payload = {
          title: typeof parsed.title === "string" && parsed.title.trim() ? parsed.title.trim() : "HAUmeyt",
          body: typeof parsed.body === "string" ? parsed.body : "",
          url: typeof parsed.url === "string" && parsed.url.trim() ? parsed.url.trim() : "/",
          tag: typeof parsed.tag === "string" && parsed.tag.trim() ? parsed.tag.trim() : "haumeyt-general",
          icon: typeof parsed.icon === "string" && parsed.icon.trim() ? parsed.icon.trim() : DEFAULT_ICON,
          badge: typeof parsed.badge === "string" && parsed.badge.trim() ? parsed.badge.trim() : DEFAULT_BADGE,
        };
      }
    } catch {
      try {
        const text = event.data.text();
        if (text) payload.body = text;
      } catch {
        // Keep default notification payload.
      }
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: payload.icon,
      badge: payload.badge,
      tag: payload.tag,
      renotify: true,
      vibrate: [120, 60, 120],
      data: { url: payload.url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const rawUrl =
    event.notification.data && typeof event.notification.data.url === "string"
      ? event.notification.data.url
      : "/";
  const targetUrl = new URL(rawUrl, self.location.origin).toString();

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin)) {
            if ("navigate" in client && client.url !== targetUrl) {
              return client.navigate(targetUrl).then((navigated) =>
                (navigated || client).focus()
              );
            }
            return client.focus();
          }
        }
        return self.clients.openWindow(targetUrl);
      })
  );
});
