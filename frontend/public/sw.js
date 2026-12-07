const CACHE_NAME = "campus-ghana-shell-v5";
const COURSE_IMAGE_CACHE_NAME = "campus-ghana-course-images-v1";
const APP_SHELL = [
  "/",
  "/manifest.webmanifest",
  "/icons/campusghana.png",
  "/icons/campusghana-192.png",
  "/icons/campusghana-512.png",
  "/icons/campusghana-maskable-512.png",
  "/icons/campusghana-180.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys
      .filter((key) => key !== CACHE_NAME && key !== COURSE_IMAGE_CACHE_NAME)
      .map((key) => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("push", (event) => {
  event.waitUntil((async () => {
    let payload;
    try {
      payload = event.data?.json();
    } catch {
      return;
    }

    if (!payload || typeof payload !== "object") return;
    const target = payload.target === "chats" ? "chats" : "announcements";
    await self.registration.showNotification(
      typeof payload.title === "string" ? payload.title.slice(0, 90) : "Campus Ghana update",
      {
        body: typeof payload.body === "string" ? payload.body.slice(0, 220) : "Open Campus Ghana to view this update.",
        icon: "/icons/campusghana-192.png",
        badge: "/icons/campusghana-192.png",
        data: { target },
      },
    );
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const target = event.notification.data?.target === "chats" ? "chats" : "announcements";
    const appUrl = new URL("/", self.location.origin);
    appUrl.searchParams.set("pushTarget", target);
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const appWindow = windows.find((client) => {
      try {
        return new URL(client.url).origin === self.location.origin;
      } catch {
        return false;
      }
    });

    if (appWindow) {
      appWindow.postMessage({ type: "campus-push-navigation", target });
      await appWindow.focus();
      return;
    }
    await self.clients.openWindow(appUrl.href);
  })());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const isNavigation = request.mode === "navigate";
  const isStaticAsset = ["style", "script", "image", "font"].includes(request.destination);

  if (!isNavigation && !isStaticAsset) return;

  if (isNavigation) {
    // Keep page shell fresh on every navigation and fall back offline.
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const responseClone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          }
          return networkResponse;
        })
        .catch(() => caches.match(request).then((res) => res || caches.match("/")))
    );
    return;
  }

  // Stale-while-revalidate for static assets.
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          if (!networkResponse || networkResponse.status !== 200 || networkResponse.type !== "basic") {
            return networkResponse;
          }

          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          return networkResponse;
        })
        .catch(() => cachedResponse || null);

      return cachedResponse || fetchPromise;
    })
  );
});