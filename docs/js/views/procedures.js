import * as api from '../api.js'
import { daysBetween, nextStep, STEPS } from '../rules.js'
import { ask, btn, close, esc, form, inDays, long, row, say, short } from '../ui.js'
const VERB = ['Sacar turno', 'Presentar los papeles', 'Esperando autorización, vence', 'Falta recibirlo, vence']
export function status(p, c) {
  if (!p.due) return { text: 'Falta cargar el vencimiento', days: -1 }
  const n = nextStep(p)
  if (!n) return { text: 'Completo', days: 9999 }
  return { text: `${VERB[p.done.length]} ${long(n.date)} (${inDays(c.today, n.date)})`, days: daysBetween(c.today, n.date) }
}
const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim() // busca sin importar acentos ni mayúsculas
export const files = (c) => c.d.documents.filter((x) => c.see(x.person_id) && plain([x.title, x.filename, x.kind, c.person(x.person_id), c.d.procedures.find((p) => p.id === x.procedure_id)?.name].join(' ')).includes(plain(c.S.q)))
  .sort((a, b) => b.created_at.localeCompare(a.created_at)).map((x) => row(`<b>${x.title ? esc(x.title) : esc(x.kind)}, ${esc(c.person(x.person_id))}</b><p class="s">${x.title ? esc(x.kind) : esc(x.filename)}</p><p class="s">${long(x.created_at.slice(0, 10))}, subido por ${esc(c.d.members.find((m) => m.id === x.uploaded_by)?.name)}</p>`, `<div class="btns">${btn('see', x.id, 'Ver')}${c.manage || x.uploaded_by === c.d.me.id ? btn('docname', x.id, 'Cambiar nombre') : ''}${c.manage ? btn('docdel', x.id, 'Quitar') : ''}</div>`)).join('') || '<p style="margin-top:12px">No hay papeles para mostrar.</p>'

export const renderProcedures = (c) => `<h2>Trámites y vencimientos</h2>${c.manage ? btn('tr', '', 'Agregar trámite', 'go') : ''}${c.d.procedures.filter((p) => c.see(p.person_id)).map((p) => ({ p, s: status(p, c) })).sort((a, b) => a.s.days - b.s.days).map(({ p, s }) => {
  const k = p.done.length
  const n = c.d.documents.filter((d) => d.procedure_id === p.id).length
  return `<div class="tr"><h3>${esc(p.name)}, ${esc(c.person(p.person_id))}</h3><p class="${s.days <= 3 ? 'bad' : ''}">${s.text}</p>${p.due ? `<div class="steps">${STEPS.map((x, i) => `<span class="${i < k ? 'd' : i === k ? 'n' : ''}">${x}${i < k ? '<br>' + short(p.done[i]) : ''}</span>`).join('')}</div><p class="s">Vence ${long(p.due)}${p.cycle_months ? `, se repite cada ${p.cycle_months} meses` : ''}${p.ref ? '. Gestión ' + esc(p.ref) : ''}. ${n} ${n === 1 ? 'archivo' : 'archivos'}</p>` : ''}${c.manage ? `<div class="btns">${p.due && k < 4 ? btn('step', p.id + '|' + k, 'Marcar: ' + STEPS[k], 'go') : ''}${p.due && (k || p.cycle) ? btn('back', p.id, 'Deshacer') : ''}${btn('up', p.id, 'Adjuntar')}${btn('tr', p.id, p.due ? 'Editar' : 'Cargar fecha')}</div>` : ''}</div>`
}).join('') || '<p>Todavía no hay trámites cargados.</p>'}
<h2>Papeles guardados</h2><label>Buscar por nombre, tipo o persona<input id="q" type="search" value="${esc(c.S.q)}"></label><div id="fl">${files(c)}</div>`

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
    form(p ? 'Editar trámite' : 'Agregar trámite', `${c.who(p?.person_id)}<label>Qué trámite es<input id="f-n" name="n" required value="${esc(p?.name)}"></label><label>Cuándo vence. Si no lo sabés, dejalo vacío<input id="f-d" name="d" type="date" value="${p?.due ?? ''}"></label><label>Se repite cada cuántos meses<input id="f-m" name="m" type="number" min="1" max="120" value="${p?.cycle_months ?? ''}" placeholder="Vacío si no se repite"></label><label>Número de gestión<input id="f-g" name="g" value="${esc(p?.ref)}"></label>${p ? btn('trdel', p.id, 'Quitar este trámite') : ''}`, 'Guardar trámite', (f) => {
      const v = { person_id: f.get('p'), name: f.get('n').trim(), due: f.get('d') || null, cycle_months: Number(f.get('m')) || null, ref: f.get('g').trim() }
      return p ? api.update('procedures', p.id, v) : api.insert('procedures', { family_id: c.d.me.family_id, ...v })
    })
    return 'keep'
  },
  trdel(i) { ask('¿Quitar este trámite?', 'Se borran sus pasos. Los archivos quedan guardados.', 'trdel2', i, 'Sí, quitar'); return 'keep' },
  async trdel2(i) { await api.remove('procedures', i); close() },
}
