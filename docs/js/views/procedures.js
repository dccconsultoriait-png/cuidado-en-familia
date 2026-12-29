import * as api from '../api.js'
import { daysBetween, nextStep, STEPS } from '../rules.js'
import { ask, btn, close, esc, form, inDays, long, open, row, say, short } from '../ui.js'
const VERB = ['Sacar turno', 'Presentar los papeles', 'Esperando autorización, vence', 'Falta recibirlo, vence']
export function status(p, c) {
  const again = p.remind_on && !p.closed_at ? { text: `Reclamar ${long(p.remind_on)} (${inDays(c.today, p.remind_on)})`, days: daysBetween(c.today, p.remind_on) } : null
  if (!p.due) return p.closed_at ? { text: 'Resuelto', days: 9999 } : again ?? { text: 'En seguimiento, sin fecha para reclamar', days: 4 }
  const s = dueStatus(p, c)
  return again ? { text: `${s.text}. ${again.text}`, days: Math.min(s.days, again.days) } : s
}
function dueStatus(p, c) {
  const n = nextStep(p)
  if (!n) return { text: 'Completo', days: 9999 }
  return { text: `${VERB[p.done.length]} ${long(n.date)} (${inDays(c.today, n.date)})`, days: daysBetween(c.today, n.date) }
}
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim() // busca sin importar acentos ni mayúsculas
export const files = (c) => c.d.documents.filter((x) => c.see(x.person_id) && plain([x.title, x.filename, x.kind, c.person(x.person_id), c.d.procedures.find((p) => p.id === x.procedure_id)?.name].join(' ')).includes(plain(c.S.q)))
  .sort((a, b) => b.created_at.localeCompare(a.created_at)).map((x) => row(`<b>${x.title ? esc(x.title) : esc(x.kind)}, ${esc(c.person(x.person_id))}</b><p class="s">${x.title ? esc(x.kind) : esc(x.filename)}</p><p class="s">${long(x.created_at.slice(0, 10))}, subido por ${esc(c.d.members.find((m) => m.id === x.uploaded_by)?.name)}</p>`, `<div class="btns">${btn('see', x.id, 'Ver')}${c.manage || x.uploaded_by === c.d.me.id ? btn('docname', x.id, 'Cambiar nombre') : ''}${c.manage ? btn('docdel', x.id, 'Quitar') : ''}</div>`)).join('') || '<p style="margin-top:12px">No hay papeles para mostrar.</p>'

const notes = (p, c) => (c.d.procedure_notes ?? []).filter((n) => n.procedure_id === p.id).sort((a, b) => (b.day + b.created_at).localeCompare(a.day + a.created_at))
const noteText = (n, c) => `<b>${long(n.day)}</b><p style="white-space:pre-wrap">${esc(n.note)}</p><p class="s">Anotó ${esc(c.d.members.find((m) => m.id === n.created_by)?.name)}</p>`
function follow(p, c) {
  const l = notes(p, c)
  return `${l.length ? row(noteText(l[0], c)) : ''}<div class="btns">${btn('prog', p.id, 'Anotar novedad', p.due ? '' : 'go')}${l.length > 1 ? btn('proghist', p.id, `Ver las ${l.length} novedades`) : ''}</div>`
}

const cards = (l, c) => l.map((p) => ({ p, s: status(p, c) })).sort((a, b) => a.s.days - b.s.days).map(({ p, s }) => {
  const k = p.done.length
  const n = c.d.documents.filter((d) => d.procedure_id === p.id).length
  return `<div class="tr"><h3>${esc(p.name)}, ${esc(c.person(p.person_id))}</h3><p class="${s.days <= 3 ? 'bad' : ''}">${s.text}</p>${p.due ? `<div class="steps">${STEPS.map((x, i) => `<span class="${i < k ? 'd' : i === k ? 'n' : ''}">${x}${i < k ? '<br>' + short(p.done[i]) : ''}</span>`).join('')}</div><p class="s">Vence ${long(p.due)}${p.cycle_months ? `, se repite cada ${p.cycle_months} meses` : ''}${p.ref ? '. Gestión ' + esc(p.ref) : ''}. ${n} ${n === 1 ? 'archivo' : 'archivos'}</p>` : p.ref || n ? `<p class="s">${[p.ref && 'Gestión ' + esc(p.ref), n && `${n} ${n === 1 ? 'archivo' : 'archivos'}`].filter(Boolean).join('. ')}</p>` : ''}${follow(p, c)}${c.manage ? `<div class="btns">${p.due && k < 4 ? btn('step', p.id + '|' + k, 'Marcar: ' + STEPS[k], 'go') : ''}${p.due && (k || p.cycle) ? btn('back', p.id, 'Deshacer') : ''}${btn('up', p.id, 'Adjuntar')}${btn('tr', p.id, 'Editar')}</div>` : ''}</div>`
}).join('')
export function renderProcedures(c) {
  const all = c.d.procedures.filter((p) => c.see(p.person_id))
  return `${c.manage ? `<div class="btns">${btn('tr', '', 'Agregar gestión', 'go')}</div>` : ''}<h2>Pedidos en seguimiento</h2>${cards(all.filter((p) => !p.due), c) || '<p>No hay pedidos en seguimiento.</p>'}
<h2>Trámites con vencimiento</h2>${cards(all.filter((p) => p.due), c) || '<p>Todavía no hay trámites cargados.</p>'}
<h2>Papeles guardados</h2><label>Buscar por nombre, tipo o persona<input id="q" type="search" value="${esc(c.S.q)}"></label><div id="fl">${files(c)}</div>`
}

export const procedureActions = {
  async step(i, c) {
    const [id, k] = i.split('|')
    await api.completeStep(id, c.today, Number(k))
    const p = c.d.procedures.find((x) => x.id === id)
    say(k === '3' ? `<b>${esc(p.name)} completo.</b>${p.cycle_months ? '<br>Ya quedó cargado el próximo vencimiento.' : ''}` : `Listo. Ahora sigue: ${STEPS[Number(k) + 1]}.`)
  },
  async back(i) { await api.undoStep(i) },
  tr(i, c) {
    const p = c.d.procedures.find((x) => x.id === i)
    form(p ? 'Editar gestión' : 'Agregar gestión', `${c.who(p?.person_id)}<label>Qué pedido o trámite es<input id="f-n" name="n" required value="${esc(p?.name)}"></label><label>Cuándo vence. Si es un pedido para ir reclamando, dejalo vacío<input id="f-d" name="d" type="date" value="${p?.due ?? ''}"></label><label>Se repite cada cuántos meses<input id="f-m" name="m" type="number" min="1" max="120" value="${p?.cycle_months ?? ''}" placeholder="Vacío si no se repite"></label><label>Número de gestión, si tiene<input id="f-g" name="g" value="${esc(p?.ref)}"></label>${p ? btn('trdel', p.id, 'Quitar este trámite') : ''}`, 'Guardar', (f) => {
      const v = { person_id: f.get('p'), name: f.get('n').trim(), due: f.get('d') || null, cycle_months: Number(f.get('m')) || null, ref: f.get('g').trim() }
      return p ? api.update('procedures', p.id, v) : api.insert('procedures', { family_id: c.d.me.family_id, ...v })
    })
    return 'keep'
  },
  prog(i, c) {
    const p = c.d.procedures.find((x) => x.id === i), event = crypto.randomUUID()
    form('Anotar novedad', `<p>${esc(p.name)}</p><label>Qué hiciste o qué te dijeron<textarea id="f-note" name="note" maxlength="2000" required placeholder="Con quién hablaste, qué pediste, qué falta"></textarea></label><label>Qué día fue<input id="f-d" name="d" type="date" value="${c.today}" max="${c.today}" required></label><label>Volver a reclamar el día. Te avisa a las 9<input id="f-r" name="r" type="date" min="${c.today}" value="${p.remind_on > c.today ? p.remind_on : ''}"></label>${p.due ? '' : '<label class="c"><input id="f-ok" name="ok" type="checkbox">Quedó resuelto</label>'}`, 'Guardar novedad',
      (f) => api.logProgress({ proc: i, event, day: f.get('d'), note: f.get('note').trim(), remind: f.get('r') || null, finished: Boolean(f.get('ok')) }))
    return 'keep'
  },
  proghist(i, c) {
    const p = c.d.procedures.find((x) => x.id === i)
    open(esc(p.name), notes(p, c).map((n) => row(noteText(n, c), c.manage || n.created_by === c.d.me.id ? btn('progdel', n.id, 'Quitar') : '')).join(''))
    return 'keep'
  },
  progdel(i) { ask('¿Quitar esta novedad?', 'Se borra para todos.', 'progdel2', i, 'Sí, quitar'); return 'keep' },
  async progdel2(i) { await api.remove('procedure_notes', i); close() },
  trdel(i) { ask('¿Quitar este trámite?', 'Se borran sus pasos y novedades. Los archivos quedan guardados.', 'trdel2', i, 'Sí, quitar'); return 'keep' },
  async trdel2(i) { await api.remove('procedures', i); close() },
}
