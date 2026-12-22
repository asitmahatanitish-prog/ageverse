const CACHE_NAME = "ageverse-v4";

const FILES_TO_CACHE = [
  "./",
  "./index.html",
  "./style.css",
  "./script.js",
  "./manifest.json",
  "./icon-192.png",
  "./icon-512.png"
];

// INSTALL
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(FILES_TO_CACHE))
      .then(() => self.skipWaiting())
  );
});

// ACTIVATE
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys =>
        Promise.all(
          keys
            .filter(key =>
              key.startsWith("ageverse-") &&
              key !== CACHE_NAME
            )
            .map(key => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// FETCH
self.addEventListener("fetch", event => {
  const request = event.request;

  if (request.method !== "GET") return;

  const url = new URL(request.url);

  if (url.origin !== self.location.origin) return;

  // Do not cache Firebase/auth/API requests
  if (
    url.pathname.includes("/__/") ||
    url.pathname.includes("/api/")
  ) return;

  const isHTML = request.mode === "navigate";

  const isCode =
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".css");

  // NETWORK FIRST: HTML, JS and CSS
  if (isHTML || isCode) {
    event.respondWith(
      fetch(request)
        .then(async response => {
          if (response.ok) {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(request, response.clone());
          }

          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);

          if (cached) return cached;

          if (isHTML) {
            return (
              await caches.match("./index.html")
            ) || new Response("Offline", {
              status: 503
            });
          }

          return new Response(
            "File unavailable offline",
            { status: 503 }
          );
        })
    );

    return;
  }

  // CACHE FIRST: Static files
  event.respondWith(
    (async () => {
      const cached = await caches.match(request);

      if (cached) return cached;

      try {
        const response = await fetch(request);

        if (response.ok) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        }

        return response;
      } catch {
        return new Response("File unavailable offline", {
          status: 503
        });
      }
    })()
  );
});

