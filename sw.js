// Service worker: makes the app installable and loads the app shell offline.
// Network-first for our own files (so updates show up right away), never touches Supabase traffic.
const CACHE = "qsi-2027-v14";
const SHELL = ["./", "index.html", "css/app.css", "js/app.js", "js/guide.js", "js/weight.js", "js/flow.js", "js/config.js", "js/vendor/supabase.js",
  "manifest.webmanifest", "icons/logo.png", "icons/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  if (e.request.destination === "video" || /\.(mp4|webm)$/i.test(url.pathname)) return; // let the browser stream videos
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match("index.html")))
  );
});
