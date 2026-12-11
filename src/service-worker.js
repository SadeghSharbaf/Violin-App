/* The build prepends a content version and an explicit static asset allowlist. */
const scope = new URL(self.registration.scope)
const path = (file) => new URL(file, scope).href
const shell = path('index.html')
const prefix = 'crescendo-static:' + scope.pathname + ':'
const cacheName = prefix + BUILD_VERSION
const staticUrls = new Set(STATIC_FILES.map(path))

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName)
    for (const url of PRECACHE_FILES.map(path)) {
      const request = new Request(url, { credentials: 'omit', cache: 'reload', redirect: 'error' })
      const response = await fetch(request)
      if (!response.ok || response.url !== url) throw new Error('Static precache incomplete')
      await cache.put(url, response)
    }
  })().catch(async (cause) => {
    await caches.delete(cacheName)
    throw cause
  }))
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter((name) => name.startsWith(prefix) && name !== cacheName).map((name) => caches.delete(name)))
    await self.clients.claim()
  })())
})

self.addEventListener('message', (event) => {
  if (event.data === 'ACTIVATE_UPDATE') event.waitUntil(self.skipWaiting())
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || request.headers.has('authorization')) return
  const url = new URL(request.url)
  if (url.origin !== scope.origin) return

  if (request.mode === 'navigate' && (url.pathname === scope.pathname || url.pathname === new URL(shell).pathname)) {
    event.respondWith((async () => {
      try {
        const response = await fetch(request, { cache: 'no-store' })
        if (response.ok || response.status < 500) return response
      } catch {
        // Only the static shell is available offline.
      }
      return (await caches.match(shell, { cacheName })) ?? Response.error()
    })())
    return
  }

  if (staticUrls.has(url.href) && ['script', 'style', 'font', 'image', 'manifest'].includes(request.destination)) {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName)
      const found = await cache.match(url.href)
      if (found) return found
      const response = await fetch(new Request(request, { credentials: 'omit', redirect: 'error' }))
      if (response.ok && response.url === url.href) {
        await cache.put(url.href, response.clone()).catch(() => undefined)
      }
      return response
    })())
  }
})
