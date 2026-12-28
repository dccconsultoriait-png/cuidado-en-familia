// Avisos en este celular.
import * as api from './api.js'
const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const registration = async () => ('serviceWorker' in navigator ? navigator.serviceWorker.getRegistration() : undefined)
const current = async () => (await registration())?.pushManager?.getSubscription()

// 'on', 'off', 'denied', 'install' (iPhone sin agregar a inicio) o 'unsupported'
export async function pushState() {
  if (!('PushManager' in window) || !('Notification' in window)) return ios() ? 'install' : 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  return Notification.permission === 'granted' && (await current()) ? 'on' : 'off'
}
const save = (family, sub) => { const { endpoint, keys } = sub.toJSON(); return api.saveSubscription({ family, endpoint, p256dh: keys.p256dh, auth: keys.auth }) }
const bytes = (b64) => Uint8Array.from(atob(b64.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

export async function enablePush(family) {
  // El permiso se pide primero: iPhone lo exige apenas se toca el botón.
  if ((await Notification.requestPermission()) !== 'granted') return
  const key = await api.pushKey()
  if (!key) throw new Error('Los avisos todavía no están listos. Probá en unos minutos.')
  const reg = await navigator.serviceWorker.ready
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) }))
  await save(family, sub)
}
export async function disablePush() {
  const sub = await current()
  if (!sub) return
  await api.dropSubscription(sub.endpoint)
  await sub.unsubscribe()
}
// El celular puede cambiar su dirección de avisos: se vuelve a guardar al abrir la app.
export async function syncPush(family) { const sub = await current(); if (sub && Notification.permission === 'granted') await save(family, sub) }
