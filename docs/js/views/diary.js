// Día a día: convulsiones y observaciones.
import * as api from '../api.js'
import { createQueue } from '../queue.js'
import { nowAR } from '../rules.js'
import { CALL, fields, URGENT } from './alert.js'
import { ask, btn, close, esc, form, hours, long, open, row, say } from '../ui.js'
export const diaryQueue = createQueue(localStorage, 'cf-diario', (a, b) => a.event === b.event)
const groupBy = (l, f) => l.reduce((o, x) => { (o[f(x)] ??= []).push(x); return o }, {}) // Object.groupBy no existe en celulares viejos
const LABEL = { convulsion: 'Convulsión', alerta: 'Señal de alarma', nota: 'Observación' }

function entries(c) {
  const wait = diaryQueue.pending().filter((x) => x.member === c.d.me.id && !c.d.diary.some((e) => e.id === x.event))
    .map((x) => ({ id: x.event, person_id: x.person, kind: x.kind, happened_at: x.at, note: x.note, created_by: x.member, waiting: true }))
  return [...wait, ...c.d.diary].filter((e) => c.see(e.person_id)).map((e) => ({ ...e, ...nowAR(new Date(e.happened_at)) })).sort((a, b) => (b.day + b.time).localeCompare(a.day + a.time))
}
const line = (e, c) => row(`<b>${LABEL[e.kind]}, ${e.time}</b>${e.note ? `<p style="white-space:pre-wrap">${esc(e.note)}</p>` : ''}<p class="s">${c.d.people.length > 1 ? esc(c.person(e.person_id)) + '. ' : ''}${e.waiting ? 'Pendiente de enviar' : 'Anotó ' + esc(c.d.members.find((m) => m.id === e.created_by)?.name)}</p>`,
  !e.waiting && (c.manage || e.created_by === c.d.me.id) ? btn('evedit', e.id, e.note ? 'Corregir' : 'Agregar detalle') : '')

export function renderDiary(c) {
  const today = entries(c).filter((e) => e.day === c.today)
  const people = c.d.people.filter((p) => c.see(p.id))
  return `<section id="diario"><h2>Día a día</h2><div class="btns">${people.filter((p) => p.alert !== 'alerta' || people.length === 1).map((p) => p.alert === 'alerta' ? btn('alarm', p.id, `Señal de alarma en ${esc(p.name)}`, 'fit') : btn('fit', p.id, people.length > 1 ? `Convulsión de ${esc(p.name)}` : 'Convulsión', 'fit')).join('')}</div>
  ${today.map((e) => line(e, c)).join('') || '<p class="s" style="margin-top:10px">Hoy no hay nada anotado.</p>'}<div class="btns">${btn('note', '', 'Anotar observación')}${btn('history', '', 'Ver historial')}</div></section>`
}

async function save(e) {
  try { await api.logEvent(e); return true } catch (x) {
    if (!x.offline) throw x
    diaryQueue.add(e)
    return false
  }
}
export async function flushDiary(member) {
  const { rejected } = await diaryQueue.flush(api.logEvent, member)
  if (rejected.length) say(`<b>No se pudo guardar lo anotado</b><br>${rejected.map((r) => `${LABEL[r.dose.kind]}, ${nowAR(new Date(r.dose.at)).time}: ${esc(r.message)}`).join('<br>')}`, 20000)
}
async function fit(person, c) {
  const now = new Date()
  const sent = await save({ event: crypto.randomUUID(), person, kind: 'convulsion', at: now.toISOString(), note: '', member: c.d.me.id })
  say(`<b>Convulsión registrada, ${nowAR(now).time}.</b><br>${sent ? '' : 'Sin señal: se envía sola al volver la conexión.<br>'}Si dura más de 5 minutos o se repite sin recuperarse, llamá a emergencias.`, 15000)
  return sent ? undefined : 'draw'
}
// Fecha y hora de Argentina, que no cambia de horario en el año.
const stamp = (day, time) => new Date(`${day}T${time}:00-03:00`).toISOString()

export const diaryActions = {
  fit(i, c) {
    const last = entries(c).find((e) => e.kind === 'convulsion' && e.person_id === i)
    if (last && Date.now() - new Date(last.happened_at) < 3 * 60000) { ask('¿Tuvo otra convulsión?', `Ya hay una registrada a las ${last.time}.`, 'fit2', i, 'Sí, fue otra'); return 'keep' }
    return fit(i, c)
  },
  async fit2(i, c) { const r = await fit(i, c); close(); return r },
  alarm(i, c) {
    const event = crypto.randomUUID(), at = new Date().toISOString(), p = c.d.people.find((x) => x.id === i)
    form(`¿Qué le ves a ${esc(p.name)}?`, fields(), 'Registrar', async (f) => {
      const signs = f.getAll('s'), note = [signs.join('. '), f.get('note').trim()].filter(Boolean).join('\n')
      if (!note) throw new api.ApiError('Marcá qué viste o escribilo.')
      const sent = await save({ event, person: i, kind: 'alerta', at, note, member: c.d.me.id })
      const doctor = p.emergency.medico ? `<br>Médico: ${esc(p.emergency.medico)}` : ''
      say(`<b>Señal de alarma registrada.</b>${sent ? '' : '<br>Sin señal: se envía sola al volver la conexión.'}${signs.some((s) => URGENT.includes(s)) ? `<br>Llamá ya al 107 y no la dejes sola.${CALL}` : `<br>Hablá con el médico hoy, sin esperar a ver si mejora. Si no lo conseguís, andá a la guardia.${doctor}`}`, 60000)
      return sent ? undefined : 'draw'
    })
    return 'keep'
  },
  note(_, c) {
    const event = crypto.randomUUID()
    form('Anotar observación', `${c.d.people.length > 1 ? c.who() : ''}<label>Qué pasó<textarea id="f-note" name="note" maxlength="2000" required placeholder="Cómo comió, durmió, estuvo de ánimo…"></textarea></label>`, 'Guardar', async (f) => {
      const sent = await save({ event, person: f.get('p') ?? c.d.people[0].id, kind: 'nota', at: new Date().toISOString(), note: f.get('note').trim(), member: c.d.me.id })
      if (!sent) say('Sin señal: se envía sola al volver la conexión.')
      return sent ? undefined : 'draw'
    })
    return 'keep'
  },
  evedit(i, c) {
    const e = entries(c).find((x) => x.id === i)
    form(LABEL[e.kind], `<label>Fecha<input id="f-d" name="d" type="date" value="${e.day}" max="${c.today}" required></label><label>Hora${hours('t', e.time, 'f-t')}</label><label>Detalle<textarea id="f-note" name="note" maxlength="2000" ${e.kind !== 'convulsion' ? 'required' : 'placeholder="Cuánto duró, cómo fue, cómo quedó después"'}>${esc(e.note)}</textarea></label><div class="btns">${btn('evdel', i, 'Quitar')}</div>`, 'Guardar', async (f) => {
      const same = f.get('d') === e.day && f.get('t') === e.time
      await api.logEvent({ event: i, person: e.person_id, kind: e.kind, at: same ? e.happened_at : stamp(f.get('d'), f.get('t')), note: f.get('note').trim() })
    })
    return 'keep'
  },
  evdel(i) { ask('¿Quitar este registro?', 'Se borra para todos.', 'evdel2', i, 'Sí, quitar'); return 'keep' },
  async evdel2(i) { await api.dropEvent(i); close() },
  history(_, c) {
    const months = Object.entries(groupBy(entries(c), (e) => e.day.slice(0, 7)))
    const name = (m) => new Date(m + '-15T12:00:00Z').toLocaleDateString('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    open('Historial', months.map(([m, l], i) => {
      const n = l.filter((e) => e.kind === 'convulsion').length, a = l.filter((e) => e.kind === 'alerta').length
      return `<details class="tr" ${i ? '' : 'open'}><summary><b>${name(m)}: ${n} ${n === 1 ? 'convulsión' : 'convulsiones'}${a ? `, ${a} ${a === 1 ? 'señal' : 'señales'} de alarma` : ''}</b></summary>${Object.entries(groupBy(l, (e) => e.day)).map(([d, x]) => `<h3 style="margin-top:14px">${long(d)}</h3>${x.map((e) => line(e, c)).join('')}`).join('')}</details>`
    }).join('') + '<p class="s" style="margin-top:14px">Se muestra el último año.</p>')
    return 'keep'
  },
}
