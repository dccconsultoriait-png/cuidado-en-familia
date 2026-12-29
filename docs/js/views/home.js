import * as api from '../api.js'
import { addDays, daysLeft, onShift } from '../rules.js'
import { btn, esc, form, inDays, long, row } from '../ui.js'
import { eventRow, events } from './agenda.js'
import { renderContacts } from './contacts.js'
import { renderDiary } from './diary.js'
import { renderDiet } from './diet.js'
import { low } from './meds.js'
import { pushBanner } from './notifications.js'
import { pillbox } from './pillbox.js'
import { status } from './procedures.js'
const name = (c, id) => c.d.members.find((m) => m.id === id)?.name ?? ''

function guards(c) {
  const hol = c.d.holidays.map((h) => h.day)
  const active = c.d.shifts.filter((s) => c.d.members.some((m) => m.id === s.member_id && m.active))
  return c.d.people.filter((p) => c.see(p.id) && active.some((s) => s.person_id === p.id)).map((p) => `<h2>Quién cuida a ${esc(p.name)}</h2>${[['Hoy', c.today], ['Mañana', addDays(c.today, 1)]].map(([l, day]) => {
    const on = onShift(active, hol, p.id, day)
    return on.map((s) => row(`<b>${esc(name(c, s.member_id))}</b><p class="s">${l}, de ${s.from_time} a ${s.to_time} h${l === 'Hoy' && c.time >= s.from_time && c.time < s.to_time ? '. Está ahora' : ''}</p>`)).join('') || row(`<b class="bad">Nadie cargado</b><p class="s">${l}</p>`)
  }).join('')}`).join('')
}
function todo(c) {
  const stock = c.editMeds ? c.d.meds.filter((m) => c.see(m.person_id) && low(m)).map((m) => row(`<b>${daysLeft(m.stock, m.times) === 1 ? 'Queda 1 día' : `Quedan ${daysLeft(m.stock, m.times)} días`} de ${esc(m.name)}</b><p class="s">${esc(c.person(m.person_id))}</p>`, btn('need', m.id, 'Pedir que lo busquen'))) : []
  const proc = c.seeProcedures ? c.d.procedures.filter((p) => c.see(p.person_id)).map((p) => ({ p, s: status(p, c) })).filter((x) => x.s.days <= 35).sort((a, b) => a.s.days - b.s.days).map(({ p, s }) => row(`<b>${esc(p.name)}, ${esc(c.person(p.person_id))}</b><p class="${s.days <= 3 ? 'bad' : 's'}">${s.text}</p>`, btn('tab', 'Gestiones', 'Abrir'))) : []
  const tasks = c.role === 'cuidadora' ? [] : c.d.tasks.filter((t) => !t.done_at && c.see(t.person_id)).map((t) => row(`<b>${esc(t.title)}, ${esc(c.person(t.person_id))}</b><p class="s">${t.assigned_to ? 'La hace ' + esc(name(c, t.assigned_to)) : 'Sin asignar'}</p>`, `<div class="btns">${t.assigned_to === c.d.me.id ? '' : btn('take', t.id, 'La hago yo')}${btn('done', t.id, 'Hecha')}</div>`))
  const all = [...stock, ...proc, ...tasks].join('')
  return c.role === 'cuidadora' ? '' : `<h2>Para resolver</h2>${all || '<p>No hay nada pendiente.</p>'}<div class="btns">${btn('task', '', 'Agregar tarea')}</div>`
}
// Con las dos personas a la vista, primero lo del día; con una sola, primero sus botones.
function today(c) {
  const pills = `<h2>Pastillero de hoy</h2><p class="s">Tocá una casilla cuando le des el remedio.</p>${pillbox(c)}${renderDiet(c)}`
  return c.S.p === 'todos' && c.d.people.length > 1 ? pills + renderDiary(c) : renderDiary(c) + pills
}
export const renderHome = (c) => `${pushBanner(c)}${today(c)}<div id="guardias">${guards(c)}</div>${todo(c)}
<h2>Lo próximo</h2>${events(c).slice(0, 4).map((x) => `<p class="s" style="margin-top:12px">${long(x.day)} (${inDays(c.today, x.day)})</p>${eventRow(x, c)}`).join('') || '<p>No hay nada agendado.</p>'}${renderContacts(c)}`
export const homeActions = {
  task(_, c) { form('Agregar tarea', `${c.who()}<label>Qué hay que hacer<input id="f-n" name="n" required placeholder="Retirar pañales"></label>`, 'Guardar tarea', (f) => api.insert('tasks', { family_id: c.d.me.family_id, person_id: f.get('p'), title: f.get('n').trim() })); return 'keep' },
  async take(i, c) { await api.update('tasks', i, { assigned_to: c.d.me.id }) },
  async done(i) { await api.update('tasks', i, { done_at: new Date().toISOString() }) },
}
