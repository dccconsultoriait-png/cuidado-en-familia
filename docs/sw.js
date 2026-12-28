// Abre la app sin señal y recibe archivos de "Compartir". Nunca guarda datos de Supabase.
const SHELL = 'app-v1'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('app-') && k !== SHELL) await caches.delete(k)
  await clients.claim()
})()))

async function receive(req) {
  const files = (await req.formData()).getAll('archivos').filter((f) => f.size)
  const cache = await caches.open('compartido')
  await Promise.all(files.map((f, i) => cache.put(`./compartido-${i}`, new Response(f, { headers: { 'content-type': f.type, 'x-nombre': encodeURIComponent(f.name) } }))))
  return Response.redirect('./#compartido', 303)
}
async function fresh(req) {
  const cache = await caches.open(SHELL)
  try {
    const r = await fetch(req)
    if (r.ok) await cache.put(req, r.clone())
    return r
  } catch (e) {
    const old = await cache.match(req, { ignoreSearch: true })
    if (old) return old
    throw e
  }
}
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (url.origin !== location.origin) return
  if (e.request.method === 'POST' && url.pathname.endsWith('/compartir')) e.respondWith(receive(e.request))
  else if (e.request.method === 'GET' && !url.pathname.startsWith('/__')) e.respondWith(fresh(e.request))
})
self.addEventListener('push', (e) => {
  const n = e.data?.json() ?? { title: 'Cuidado en familia', body: 'Hay algo para mirar en la app.' }
  e.waitUntil(self.registration.showNotification(n.title, { body: n.body, tag: n.key, icon: 'icon-192.png', badge: 'icon-192.png', lang: 'es-AR' }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil((async () => {
    const open = (await clients.matchAll({ type: 'window' })).find((c) => c.url.startsWith(self.registration.scope))
    await (open ? open.focus() : clients.openWindow('./'))
  })())
})
