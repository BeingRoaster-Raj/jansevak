// Cache only anonymous fallback files. Always fetch navigations from the network first.
const cacheName = "jansevak-recovery-v1"
const fallback = "/offline.html"
const script = "/reconnect.js"
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll([fallback, script])))
})
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(
        names
          .filter((name) => name.startsWith("jansevak-recovery-") && name !== cacheName)
          .map((name) => caches.delete(name)),
      )
      await self.clients.claim()
    })(),
  )
})
self.addEventListener("fetch", (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (request.method !== "GET" || url.origin !== self.location.origin) return
  if (url.pathname === script) {
    event.respondWith(fetch(request).catch(() => caches.match(script, { cacheName })))
    return
  }
  if (request.mode !== "navigate" || /^\/(api|uploads|__)(\/|$)/.test(url.pathname)) return
  event.respondWith(
    fetch(request).catch(async () => {
      const response = await caches.match(fallback, { cacheName })
      return response ?? Response.error()
    }),
  )
})
