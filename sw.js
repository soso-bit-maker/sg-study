/* オフライン用：アプリ本体を端末に保存し、ネットがなくても起動できるようにする
   ネットにつながっているときは毎回最新版を取りに行き（ブラウザの一時保存も使わない）、
   つながらないときだけ端末に保存した版を使う */
var CACHE = "sg-shell-v1.0.3";
var SHELL = ["./", "index.html", "style.css", "app.js", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(SHELL.map(function (u) { return fetch(new Request(u, { cache: "reload" })).then(function (r) { if (r.ok) return c.put(u, r); }); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) { return Promise.all(ks.filter(function (k) { return /^sg-shell-/.test(k) && k !== CACHE; }).map(function (k) { return caches.delete(k); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.indexOf("/__sg-content/") >= 0) return;
  e.respondWith(caches.open(CACHE).then(function (c) {
    return fetch(e.request.url, { cache: "no-cache" }).then(function (r) {
      if (r.ok) c.put(e.request, r.clone());
      return r;
    }).catch(function () {
      return c.match(e.request, { ignoreSearch: true }).then(function (hit) { return hit || c.match("index.html"); });
    });
  }));
});
