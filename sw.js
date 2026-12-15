/* 라이프스터디 service worker
   - app shell: network first, cache fallback (updates show up on the next open)
   - data/*.json: network first, cache fallback (messages read once work offline)
   Bump VERSION whenever index.html changes so old caches are dropped. */
var VERSION = "3";
var SHELL_CACHE = "ls-shell-" + VERSION;
var DATA_CACHE = "ls-data-" + VERSION;
var SHELL = [
  "./",
  "./index.html",
  "./manifest.json",
  "./icons/icon-192.png?v=2",
  "./icons/icon-512.png?v=2"
];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(SHELL_CACHE)
      .then(function (c) { return c.addAll(SHELL); })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        if (k !== SHELL_CACHE && k !== DATA_CACHE && k.indexOf("ls-") === 0) {
          return caches.delete(k);
        }
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;  // font CDN etc. -> network
  // OneSignal service worker lives under push/onesignal/ with its own scope.
  // Never cache or answer for that path so the two workers cannot get in each other's way.
  if (url.pathname.indexOf("/push/") >= 0) return;
  e.respondWith(networkFirst(req, /\/data\//.test(url.pathname) ? DATA_CACHE : SHELL_CACHE));
});

function networkFirst(req, cacheName) {
  return caches.open(cacheName).then(function (cache) {
    return fetch(req).then(function (res) {
      if (res && res.ok && res.type === "basic") {
        cache.put(req, res.clone());
      }
      return res;
    }).catch(function () {
      return cache.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        if (req.mode === "navigate") {
          return caches.match(new URL("./index.html", self.registration.scope).href);
        }
        return new Response("offline", {
          status: 503,
          statusText: "offline",
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      });
    });
  });
}
