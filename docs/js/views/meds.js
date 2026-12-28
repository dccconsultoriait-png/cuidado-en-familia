import * as api from '../api.js'
import { addDays, dailyTotal, daysLeft } from '../rules.js'
import { $, ask, btn, close, esc, form, hours, long, open, qty, row, say, UNITS } from '../ui.js'
import { pillbox } from './pillbox.js'
import { coverageSelect, coverageText, renderSpending } from './spending.js'
export const low = (m) => { const n = daysLeft(m.stock, m.times); return n !== null && n <= 10 }

export const renderMeds = (c) => `<h2>Tomas de hoy</h2>${pillbox(c)}<h2>Remedios, dosis y horarios</h2>${c.editMeds ? btn('med', '', 'Agregar remedio', 'go') : ''}<div id="remedios">${c.d.meds.filter((m) => c.see(m.person_id)).map((m) => {
  const n = daysLeft(m.stock, m.times)
  return row(`<b>${esc(m.name)}, ${esc(c.person(m.person_id))}</b>${m.strength ? `<p>${esc(m.strength)}</p>` : ''}<ul style="margin:6px 0;padding-left:20px">${m.times.map((t) => `<li><b>${t.time} h</b>: ${esc(qty(t.qty, m.unit))}</li>`).join('')}</ul><p>Total por día: <b>${esc(qty(dailyTotal(m.times), m.unit))}</b></p>${m.notes ? `<p class="s">${esc(m.notes)}</p>` : ''}${c.role === 'cuidadora' ? '' : `<p class="s">${coverageText(m.coverage)}</p>`}<p class="s">Quedan ${esc(qty(m.stock, m.unit))}</p>${n === null ? '' : `<p class="${low(m) ? 'bad' : ''}">${n === 0 ? 'No alcanza para hoy completo' : 'Alcanza hasta el ' + long(addDays(c.today, n - 1))}</p>`}`,
    c.editMeds ? `<div class="btns">${btn('med', m.id, 'Editar')}${btn('buy', m.id, 'Cargar compra')}${btn('need', m.id, 'Pedir que lo busquen')}</div>` : '')
}).join('')}</div><p class="s" style="margin-top:14px">La dosis y los horarios los define siempre el médico.</p>${renderSpending(c)}`

const line = (t, q) => `<div class="hr"><label>Hora${hours('t', t)}</label><label>Cantidad<input name="c" type="number" min="0.05" step="any" inputmode="decimal" required value="${q}"></label>${btn('hdel', '', 'Quitar')}</div>`
export const medActions = {
  med(i, c) {
    const m = c.d.meds.find((x) => x.id === i)
    form(m ? 'Editar remedio' : 'Agregar remedio', `${c.who(m?.person_id)}<label>Nombre del remedio<input id="f-n" name="n" required value="${esc(m?.name)}"></label><label>Concentración, como figura en la caja<input id="f-z" name="z" placeholder="Ej.: 500 mg" value="${esc(m?.strength)}"></label><label>Se toma en<select id="f-u" name="u">${Object.keys(UNITS).map((u) => `<option ${m?.unit === u ? 'selected' : ''}>${u}</option>`).join('')}</select></label><div><b>Horarios y cuánto toma en cada uno</b><p class="s">Copialo de la receta. Medio comprimido es 0,5.</p><div id="hs">${m ? m.times.map((t) => line(t.time, t.qty)).join('') : line('', '')}</div>${btn('hadd', '', 'Agregar otro horario')}</div><label>Cuánto hay en casa ahora<input id="f-s" name="s" type="number" min="0" step="any" inputmode="decimal" required value="${m ? m.stock : ''}"></label><label>Cuánto cubre la obra social (PAMI u otra)${coverageSelect(m?.coverage)}</label><label>Indicaciones<input id="f-o" name="o" placeholder="Ej.: con comida" value="${esc(m?.notes)}"></label>${m ? btn('meddel', m.id, 'Quitar este remedio') : ''}`, 'Guardar remedio', async (f) => {
      const stock = Number(f.get('s'))
      const x = { family_id: c.d.me.family_id, person_id: f.get('p'), name: f.get('n').trim(), strength: f.get('z').trim(), unit: f.get('u'), notes: f.get('o').trim(), coverage: Number(f.get('cov')), times: f.getAll('t').map((time, k) => ({ time, qty: Number(f.getAll('c')[k]) })) }
      if (m) x.id = m.id
      if (!m || stock !== Number(m.stock)) x.stock = stock // si no se tocó, no pisa tomas marcadas mientras tanto
      await api.saveMed(x)
      say('Remedio guardado. Revisá que coincida con la receta.')
    })
    return 'keep'
  },
  hadd() { $('hs').insertAdjacentHTML('beforeend', line('', '')); return 'keep' },
  hdel(_, c, b) { if ($('hs').children.length > 1) b.closest('.hr').remove(); else say('Tiene que quedar al menos un horario.'); return 'keep' },
  meddel(i, c) { const m = c.d.meds.find((x) => x.id === i); ask(`¿Quitar ${esc(m.name)}?`, `Deja de aparecer en el pastillero de ${esc(c.person(m.person_id))}. Las tomas ya registradas se conservan.`, 'meddel2', i, 'Sí, quitar'); return 'keep' },
  async meddel2(i) { await api.update('meds', i, { active: false }); close() },
  need(i, c) {
    const m = c.d.meds.find((x) => x.id === i)
    const n = daysLeft(m.stock, m.times)
    const t = `Hola, ${n === 1 ? 'queda 1 día' : `quedan ${n} días`} de ${m.name} ${m.strength} de ${c.person(m.person_id)}. ¿Podés buscarlo?`
    open('Mensaje listo', `<p id="tx">${esc(t)}</p><div class="btns"><a class="go" href="https://wa.me/?text=${encodeURIComponent(t)}" target="_blank" rel="noopener">Mandar por WhatsApp</a>${btn('copytx', '', 'Copiar')}</div>`)
    return 'keep'
  },
  copytx() { navigator.clipboard.writeText($('tx').textContent).then(() => say('Mensaje copiado.'), () => say('No se pudo copiar.')); return 'keep' },
}
