// The phone app's worker (2026-12-14): the page's own files from the network first, the last copy when offline,
// and a tap on a notification opens the app. It never sees the castles: they live in the page's «#» / storage.
"use strict";
const SHELL = "psy-shell-v5";
const FILES = ["./", "./index.html", "./app.js", "./city.js", "./style.css", "./city.webp", "./readex-arabic.woff2", "./readex-latin.woff2", "./manifest.json", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => { e.waitUntil(self.clients.claim()); });

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;   // ntfy.sh, Telegram: as they are
  // always asks GitHub whether a file changed (never the phone's own copy first): a new upload shows at once
  const req = e.request.mode === "navigate" ? e.request : new Request(e.request, { cache: "no-cache" });
  e.respondWith(fetch(req).then((r) => {
    const copy = r.clone();
    caches.open(SHELL).then((c) => c.put(e.request, copy));
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});

// the danger bell (2026-12-14): the app sends a sealed message through the phone's own push service; the phone opens it
// here and rings, even with the app closed. Nothing else comes this way.
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { t: "⚠ P. S. Y. C. H. O", b: e.data ? e.data.text() : "" }; }
  // the box's new address (2026-12-20): kept for the page, shown quietly (the phone wants every push shown)
  const keepAddr = d.u && /^https:\/\//.test(d.u)
    ? caches.open("psy-addr").then((c) => c.put("./addr", new Response(JSON.stringify({ u: d.u, at: Date.now() }))))
    : Promise.resolve();
  e.waitUntil(keepAddr.then(() => self.registration.showNotification(d.t || "⚠ خطر", {
    body: d.b || "", icon: "icon-192.png", badge: "icon-192.png", dir: "rtl", lang: "ar",
    tag: d.d ? "psy-danger" : (d.u ? "psy-addr" : "psy"), renotify: !d.s, silent: !!d.s, requireInteraction: !!d.d,
    vibrate: d.s ? [] : [700, 250, 700, 250, 1200],
  })));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((list) =>
    list.length ? list[0].focus() : self.clients.openWindow("./index.html")));
});
