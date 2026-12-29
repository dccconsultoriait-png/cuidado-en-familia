// Sesión, carga de datos, navegación y eventos. Cada sección vive en views/.
import * as api from './api.js'
import * as store from './store.js'
import { $, ask, btn, close, esc, form, full, onSubmit, open, say } from './ui.js'
import { latest } from './latest.js'
import { disablePush, pushState, syncPush } from './push.js'
import { nowAR } from './rules.js'
import { actions as family } from './views/family.js'
import { inviteToken, pasteInvite, renderInactive, renderLogin, submitLogin } from './views/login.js'
import { flushDoses, queue } from './views/pillbox.js'
import { diaryQueue, flushDiary } from './views/diary.js'
import { suggestPaid } from './views/spending.js'
import { takeShared, uploadForm } from './views/upload.js'
import { sections, sectionActions } from './views/sections.js'

const S = { d: null, tab: 'Inicio', p: 'todos', q: '', screen: 'loading', staleAt: null, push: null }
const TABS = { gestor: ['Gestiones'], familia: ['Gestiones'] }
const tabs = () => ['Inicio', 'Agenda', 'Medicación', 'Terapias', ...(TABS[S.d.me.role] ?? [])]

function context() {
  const { d } = S
  const role = d.me.role
  const { day: today, time } = nowAR()
  return {
    d, S, reload: refresh, today, time, role,
    manage: role === 'gestor',
    editMeds: ['gestor', 'medicacion'].includes(role),
    seeProcedures: ['gestor', 'familia'].includes(role),
    person: (id) => d.people.find((p) => p.id === id)?.name ?? '',
    see: (id) => S.p === 'todos' || S.p === id,
    who: (sel = S.p) => `<label>De quién es<select id="f-p" name="p">${d.people.map((p) => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>`,
  }
}

function draw() {
  const inside = S.screen === 'app'
  document.querySelector('nav').hidden = !inside
  $('up').hidden = !inside
  $('top').innerHTML = inside ? btn('menu', '', esc(S.d.me.name)) + btn('sos', '', 'Emergencia', 'sos') : ''
  $('seg').innerHTML = ''
  $('sub').textContent = ''
  if (!inside) {
    $('tit').textContent = 'Cuidado en familia'
    $('main').innerHTML = { login: renderLogin, inactive: renderInactive, loading: () => '<p style="margin-top:24px">Cargando…</p>', error: () => `<h2>No se pudo cargar</h2><p>Revisá la conexión y probá de nuevo.</p><div class="btns">${btn('retry', '', 'Reintentar', 'go')}</div>` }[S.screen]()
    return
  }
  if (!tabs().includes(S.tab)) S.tab = 'Inicio'
  const c = context()
  $('tit').textContent = S.tab === 'Inicio' ? 'Hoy, ' + full(c.today) : S.tab
  $('sub').textContent = S.staleAt ? `Sin conexión. Estás viendo los datos de las ${S.staleAt}.` : ''
  if (S.d.people.length > 1) $('seg').innerHTML = [['todos', 'Todos'], ...S.d.people.map((p) => [p.id, p.name])].map(([k, l]) => `<button type="button" data-a="p" data-i="${k}" aria-pressed="${S.p === k}">${esc(l)}</button>`).join('')
  $('nav').innerHTML = tabs().map((t) => `<button type="button" data-a="tab" data-i="${t}" ${t === S.tab ? 'aria-current="page"' : ''}>${t}</button>`).join('')
  $('main').innerHTML = sections[S.tab](c)
}

const refresh = latest(doRefresh)
async function doRefresh() {
  const { day, time } = nowAR()
  try {
    let d = await api.load(day)
    if (d?.me && [...queue.pending(), ...diaryQueue.pending()].some((x) => x.member === d.me.id)) { await flushDoses(d.me.id); await flushDiary(d.me.id); d = await api.load(day) }
    if (!d) { store.clear(); S.d = null; S.screen = 'login' } else if (!d.me) { store.clear(); S.d = null; S.screen = 'inactive'; if ($('dlg').open) close() } else {
      S.d = d; S.screen = 'app'; S.staleAt = null
      store.save({ d, time })
      S.push = await pushState().catch(() => null)
    }
  } catch (e) {
    const old = store.read()
    if (S.d) S.staleAt ??= old?.time ?? time
    else if (old) { S.d = old.d; S.screen = 'app'; S.staleAt = old.time } else S.screen = 'error'
  }
  draw()
}

const actions = {
  tab(i) { S.tab = i; scrollTo(0, 0); return 'draw' },
  p(i) { S.p = i; return 'draw' },
  close() { close(); return 'keep' },
  retry() {},
  menu(_, c) {
    open(esc(c.d.me.name), `<div class="btns">${btn('notices', '', 'Avisos')}${c.manage ? btn('family', '', 'Familia, guardias e invitaciones', 'go') : ''}${btn('password', '', 'Cambiar contraseña')}${btn('signout', '', 'Cerrar sesión')}</div>`)
    return 'keep'
  },
  hush() { $('msg').textContent = ''; return 'keep' },
  password() {
    form('Cambiar contraseña', '<label>Contraseña nueva, de al menos 8 letras o números<input id="f-new" name="n" type="text" minlength="8" maxlength="72" autocomplete="new-password" autocapitalize="none" spellcheck="false" required></label><p class="s">Se ve mientras la escribís. Anotala.</p>', 'Guardar contraseña', async (f) => {
      await api.changePassword(f.get('n'))
      say('Contraseña cambiada. Usala para ingresar en el celular.', 12000)
    })
    return 'keep'
  },
  signout(_, c) {
    if (!c || !(queue.pending().length + diaryQueue.pending().length)) return actions.signout2()
    ask('Hay cosas sin enviar', 'Si cerrás sesión ahora, se pierden. Esperá a tener señal.', 'signout2', '', 'Cerrar igual')
    return 'keep'
  },
  async signout2() { await disablePush().catch(() => { /* sin señal: el servidor lo descarta después */ }); await api.signOut(); store.clear(); S.d = null; if ($('dlg').open) close() },
  ...family,
  ...sectionActions,
}

// Una acción devuelve 'keep' (no tocar), 'draw' (redibujar) o nada (volver a cargar).
async function act(fn, onError) {
  try {
    const r = await fn()
    if (r === 'keep') return
    if (r === 'draw') draw()
    else await refresh()
  } catch (e) { onError(e.message) }
}
document.addEventListener('click', async (e) => {
  const b = e.target.closest('[data-a]')
  if (!b || b.disabled || !actions[b.dataset.a]) return
  b.disabled = true
  await act(() => actions[b.dataset.a](b.dataset.i, S.d && context(), b), (m) => say(esc(m)))
  b.disabled = false
})
document.addEventListener('submit', async (e) => {
  e.preventDefault()
  if (e.target.id === 'fm-invite') return pasteInvite(e.target)
  if (e.target.id.startsWith('fm-')) { if (await submitLogin(e.target)) await refresh(); return }
  const b = e.target.querySelector('button.go')
  b.disabled = true
  await act(async () => {
    const r = await onSubmit(new FormData(e.target))
    if (r !== 'keep') close()
    return r
  }, (m) => { $('fm-err').textContent = m; $('fm-err').scrollIntoView({ block: 'center' }) })
  b.disabled = false
})
document.addEventListener('input', (e) => {
  suggestPaid(e)
  if (e.target.id === 'q') { S.q = e.target.value; $('fl').innerHTML = sections.files(context()) } })

const busy = () => $('dlg').open || document.activeElement?.id === 'q'
addEventListener('focus', () => { if (S.screen !== 'login') refresh() })
addEventListener('online', () => refresh())
addEventListener('hashchange', () => { if (inviteToken()) { S.screen = 'login'; draw() } })
setInterval(() => { if (!document.hidden && S.screen === 'app' && !busy()) refresh() }, 60000)

if (inviteToken()) { S.screen = 'login'; draw() } else start()
async function start() {
  const shared = await takeShared()
  await refresh()
  if (S.push === 'on') syncPush(S.d.me.family_id).catch(() => { /* se reintenta al volver a abrir */ })
  if (shared && S.d) uploadForm(context(), null, shared)
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* sin service worker la app funciona igual */ })
