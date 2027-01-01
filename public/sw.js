// Only a public fallback is persisted. Next handles versioned chunks, RSC
// requests and navigations. Never intercept auth, database or mutation calls.
const CACHE = "momentm-offline-v2";
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const response = await fetch("/offline.html", {cache: "no-store"});
    if (!response.ok || response.redirected) throw Error("Offline page unavailable");
    const cache = await caches.open(CACHE);
    await cache.put("/offline.html", response);
  })());
});
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith("momentm-offline-") && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.mode !== "navigate" || req.method !== "GET" ||
      url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  event.respondWith(fetch(req, {cache:"no-store"}).catch(async () =>
    (await caches.match("/offline.html", {cacheName:CACHE})) || Response.error()
  ));
});

self.addEventListener("notificationclick", event => {
  if (event.notification.tag.startsWith("schedule-")) {
    event.notification.close();
    let path=event.notification.data?.path;
    // Older Dev samples use the default Today route. Preserve the read receipt.
    if (event.notification.title === "Test · Milestones" && typeof path === "string") {
      path = path.replace(/^\/today(?=\?|$)/, "/progress");
    }
    if (typeof path==="string" && /^\/(workouts|challenge|today|nutrition|progress|profile|drafts)(\?|$)/.test(path)) event.waitUntil(self.clients.openWindow(path));
    return;
  }
  if (!["momentm-device-test", "momentm-background-test"].includes(event.notification.tag)) return;
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({type:"window"});
    const app = windows.find(client => client.focused) ?? windows[0];
    if (app) return app.focus();
    return self.clients.openWindow("/settings#notifications");
  })());
});

// The settings page verifies the active worker before issuing a test.
self.addEventListener("message", event => {
  if (event.data === "momentm:push-ready") event.ports[0]?.postMessage("ready");
});

self.addEventListener("push", event => {
  let payload;
  try {payload=event.data?.json()} catch { /* Legacy test */ }
  if(payload?.type==="schedule"){
    event.waitUntil(self.clients.matchAll({type:"window"}).then(windows=>windows.forEach(w=>w.postMessage("momentm:notice"))));
    const badge=Number(payload.badge);
    if(Number.isFinite(badge)&&navigator.setAppBadge)event.waitUntil((badge>0?navigator.setAppBadge(badge):navigator.clearAppBadge()).catch(()=>{}));
    event.waitUntil(self.registration.showNotification(payload.title,{
      body:payload.body,tag:"schedule-"+payload.slot,icon:"/pwa/icon-192.png?v=b3",data:{path:payload.path}
    }));
    return;
  }
  event.waitUntil(self.registration.showNotification("MOMENTM", {
    body: "Your background push arrived! Tap to open MOMENTM.",
    icon: "/pwa/icon-192.png?v=b3",
    tag: "momentm-background-test",
  }));
});
