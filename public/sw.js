// Service worker v1.1.0 - synchronous top-level push & notificationclick registration
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      if (self.caches) {
        const cacheNames = await self.caches.keys();
        await Promise.all(
          cacheNames
            .filter((name) => name === "start-url" || name === "dev")
            .map((name) => self.caches.delete(name))
        );
      }
      await self.clients.claim();
    })()
  );
});

self.addEventListener("push", (event) => {
  let data = {
    title: "Missing Attendance Alert 🚨",
    body: "You have pending attendance alerts. Tap to open My Periods.",
    url: "/dashboard/my-periods",
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        data = { ...data, ...parsed };
      }
    } catch {
      const text = event.data.text?.();
      if (text) {
        data.body = text;
      }
    }
  }

  const options = {
    body: data.body,
    icon: data.icon || "/api/app-icon",
    badge: data.badge || "/api/app-icon",
    vibrate: [100, 50, 100],
    tag: data.tag || "scofist-missing-attendance",
    renotify: true,
    data: {
      dateOfArrival: Date.now(),
      primaryKey: "2",
      url: data.url || "/dashboard/my-periods",
    },
  };

  event.waitUntil(
    self.registration.showNotification(
      data.title || "Missing Attendance Alert 🚨",
      options
    )
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const rawUrl =
    (event.notification.data && event.notification.data.url) ||
    "/dashboard/my-periods";
  const targetUrl = new URL(rawUrl, self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async (clientList) => {
        for (let i = 0; i < clientList.length; i++) {
          const client = clientList[i];
          if (client.url === targetUrl && "focus" in client) {
            return client.focus();
          }
        }
        for (let i = 0; i < clientList.length; i++) {
          const client = clientList[i];
          if ("navigate" in client && "focus" in client) {
            const navigated = await client.navigate(targetUrl);
            return navigated ? navigated.focus() : client.focus();
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      })
  );
});
