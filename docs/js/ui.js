import { daysBetween } from './rules.js'
export const $ = (i) => document.getElementById(i)
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
export const btn = (a, i, l, c = '') => `<button type="button" class="${c}" data-a="${a}" data-i="${esc(i)}">${l}</button>`
export const row = (a, b = '') => `<div class="row"><div>${a}</div>${b}</div>`
const asDate = (s) => new Date(s + 'T12:00:00Z')
export const long = (s) => asDate(s).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' })
export const full = (s) => asDate(s).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
export const short = (s) => asDate(s).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric', timeZone: 'UTC' })
export const inDays = (today, s) => { const n = daysBetween(today, s); return n < 0 ? `hace ${-n} ${n === -1 ? 'día' : 'días'}` : n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días` }
export const UNITS = { comprimidos: 'comprimido', cápsulas: 'cápsula', ml: 'ml', gotas: 'gota', sobres: 'sobre', parches: 'parche', disparos: 'disparo' }
export const qty = (n, u) => (+Number(n).toFixed(2)).toLocaleString('es-AR') + ' ' + (n <= 1 && n > 0 ? UNITS[u] ?? u : u)
export const WEEK = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado']
// Lista en 24 h: input type=time muestra 10:00 en vez de 22:00 en algunos celulares.
export function hours(name, value = '', id = '') {
  const l = Array.from({ length: 96 }, (_, k) => `${String(k >> 2).padStart(2, '0')}:${String((k % 4) * 15).padStart(2, '0')}`)
  if (value && !l.includes(value)) l.push(value)
  return `<select name="${name}" ${id && `id="${id}"`} required><option value="">Elegir</option>${l.sort().map((x) => `<option value="${x}" ${x === value ? 'selected' : ''}>${x} h</option>`).join('')}</select>`
}
export const weekdays = (sel = []) => `<fieldset><legend>Días</legend>${[1, 2, 3, 4, 5, 6, 0].map((d) => `<label class="c"><input type="checkbox" name="w" value="${d}" ${sel.includes(d) ? 'checked' : ''}>${WEEK[d]}</label>`).join('')}</fieldset>`

let timer
export function say(html, ms = 6000) { $('msg').innerHTML = html + (ms > 10000 ? `<div class="btns">${btn('hush', '', 'Entendido')}</div>` : ''); clearTimeout(timer); timer = setTimeout(() => { $('msg').textContent = '' }, ms) }
export function open(title, html) {
  $('dlg').innerHTML = `<div class="row" style="border:0;padding-top:0;flex-wrap:nowrap"><h2 style="margin:0">${title}</h2>${btn('close', '', 'Cerrar')}</div>${html}`
  if (!$('dlg').open) $('dlg').showModal()
}
export const close = () => $('dlg').close()
export let onSubmit = null
export function form(title, html, label, fn) {
  onSubmit = fn
  open(title, `<form id="fm">${html}<p id="fm-err" class="bad" role="alert"></p><button class="go">${label}</button></form>`)
}
export const ask = (title, text, action, i, yes) => open(title, `<p>${text}</p><div class="btns">${btn(action, i, yes, 'go')}${btn('close', '', 'No')}</div>`)
