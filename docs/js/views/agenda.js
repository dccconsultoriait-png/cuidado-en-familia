import * as api from '../api.js'
import { addDays, nextStep, nowAR, STEPS, weekday } from '../rules.js'
import { ask, btn, close, esc, form, hours, inDays, long, row } from '../ui.js'

export function events(c) {
  const e = c.d.appointments.map((a) => { const x = nowAR(new Date(a.starts_at)); return { person: a.person_id, day: x.day, time: x.time, title: a.title, note: a.place, del: a.id } })
  for (let k = 0; k < 14; k++) {
    const day = addDays(c.today, k)
    for (const t of c.d.therapies) if (t.weekdays.includes(weekday(day))) e.push({ person: t.person_id, day, time: t.time, title: t.name, note: 'Terapia' })
  }
  if (c.seeProcedures) for (const p of c.d.procedures) {
    if (!nextStep(p)) continue
    for (let k = p.done.length; k < 2; k++) e.push({ person: p.person_id, day: addDays(p.due, k ? -15 : -30), time: '', title: `${p.name}: ${STEPS[k].toLowerCase()}` })
    e.push({ person: p.person_id, day: p.due, time: '', title: `${p.name}: vence`, due: true })
  }
  return e.filter((x) => c.see(x.person) && x.day >= c.today).sort((a, b) => (a.day + a.time).localeCompare(b.day + b.time))
}
export const eventRow = (x, c, del) => row(`<b>${esc(x.title)}</b><p class="s">${esc(c.person(x.person))}${x.time ? ', ' + x.time + ' h' : ''}${x.note ? ', ' + esc(x.note) : ''}</p>`, x.due ? '<span class="bad">Vence</span>' : del && x.del && c.editMeds ? btn('evdel', x.del, 'Quitar') : '')

export function renderAgenda(c) {
  let last = ''
  return `<h2>Agenda</h2>${c.editMeds ? btn('ev', '', 'Agregar turno', 'go') : ''}${events(c).map((x) => {
    const h = last === x.day ? '' : `<h3 style="margin-top:24px">${long(x.day)} <small>${inDays(c.today, x.day)}</small></h3>`
    last = x.day
    return h + eventRow(x, c, true)
  }).join('') || '<p>No hay nada agendado.</p>'}`
}
export const agendaActions = {
  ev(_, c) {
    form('Agregar turno', `${c.who()}<label>Qué es<input id="f-n" name="n" required placeholder="Neurólogo, estudio, trámite"></label><label>Fecha<input id="f-d" name="d" type="date" min="${c.today}" required></label><label>Hora${hours('h', '', 'f-h')}</label><label>Lugar<input id="f-l" name="l"></label>`, 'Guardar turno', (f) =>
      api.insert('appointments', { family_id: c.d.me.family_id, person_id: f.get('p'), title: f.get('n').trim(), starts_at: `${f.get('d')}T${f.get('h')}:00-03:00`, place: f.get('l').trim() }))
    return 'keep'
  },
  evdel(i) { ask('¿Quitar este turno?', 'Se borra de la agenda de todos.', 'evdel2', i, 'Sí, quitar'); return 'keep' },
  async evdel2(i) { await api.remove('appointments', i); close() },
}
