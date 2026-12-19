// Minimal pass-through service worker enabling reliable PWA installability
// without serving stale cached API responses.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Pass all requests straight through to the network.
});
