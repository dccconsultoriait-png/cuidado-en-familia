// Alimentación. El plan de base es orientación general para adultos: lo confirma o reemplaza un médico o nutricionista.
import * as api from '../api.js'
import { weightAlert } from '../rules.js'
import { ask, btn, close, esc, form, hours, long, open, row, say } from '../ui.js'
const ATE = { 1: 'Comió todo', 0.5: 'Comió la mitad', 0.25: 'Comió poco', 0: 'No comió' }
const GLASSES = 8
const BASE = [
  ['08:00', 'Desayuno', 'Leche entera o yogur entero. Pan con queso, manteca o dulce. Una fruta.'],
  ['10:30', 'Colación', 'Yogur entero, fruta o queso con pan.'],
  ['13:00', 'Almuerzo', 'Carne, pollo, pescado o huevo. Verduras. Arroz, fideos, papa, polenta o lentejas, con una cucharada de aceite.'],
  ['16:00', 'Merienda', 'Leche entera con un sándwich de queso o una porción de budín.'],
  ['18:30', 'Colación', 'Flan, arroz con leche, yogur entero o queso.'],
  ['21:00', 'Cena', 'Como el almuerzo, variando la carne y las verduras. Postre: fruta o lácteo.'],
]
const RISKS = ['Hace 5 días o más que come muy poco o casi nada', 'Bajó mucho de peso en los últimos meses, o está muy flaca', 'Tose, se atraganta o le queda la voz mojada al comer o tomar', 'Tiene una dieta especial (por ejemplo, cetogénica para la epilepsia), alergias o celiaquía', 'Tiene diabetes, o problemas de riñón, corazón o hígado', 'Le limitaron los líquidos, o se alimenta por sonda']
const TIPS = ['Ofrecé poco y seguido: algo cada 2 o 3 horas.', 'Sumale alimento sin agrandar el plato: leche en polvo a la leche, purés y sopas; aceite, queso rallado, huevo o manteca a las comidas.', 'Dale la bebida después de comer y no antes, así no se llena.', 'Que coma sentada, sin apuro y bien despierta, y que siga sentada media hora después.', 'Pesala una vez por semana, el mismo día y con ropa parecida.']
const items = (c, p) => (c.d.diet_items ?? []).filter((x) => x.person_id === p.id).sort((a, b) => a.time.localeCompare(b.time))
const weights = (c, p) => (c.d.weights ?? []).filter((x) => x.person_id === p.id).sort((a, b) => (b.day + b.created_at).localeCompare(a.day + a.created_at))
const kg = (n) => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 1 }) + ' kg'
const find = (c, i) => c.d.people.find((p) => p.id === i)
const loss = (c, p) => { const a = weightAlert(weights(c, p)); return a ? `<p class="bad">Bajó ${kg(a.lost)} (${a.percent}%) desde el ${long(a.since)}. Avisale al médico.</p>` : '' }

function block(p, c, title) {
  const list = items(c, p), d = p.diet ?? {}
  const today = (c.d.intake ?? []).filter((x) => x.person_id === p.id && x.day === c.today)
  const head = title ? `<h3 style="margin-top:14px">${esc(p.name)}</h3>` : ''
  if (!list.length && !d.ind && !d.gl) return c.editMeds ? `${head}<p>Todavía no hay un plan de comidas.</p><div class="btns">${btn('diet', p.id, 'Armar plan')}</div>` : ''
  const glasses = today.filter((x) => x.kind === 'vaso')
  const mine = glasses.some((x) => c.manage || x.created_by === c.d.me.id)
  return `${head}${loss(c, p)}${list.length && !d.by ? '<p class="s">Plan de base sin indicación médica. Falta que lo confirme un médico o nutricionista.</p>' : ''}${d.ind ? `<p style="white-space:pre-wrap"><b>Indicaciones:</b> ${esc(d.ind)}</p>` : ''}
  ${list.map((x) => { const r = today.find((y) => y.item_id === x.id); return row(`<b>${x.time} ${esc(x.name)}</b>${x.detail ? `<p style="white-space:pre-wrap">${esc(x.detail)}</p>` : ''}${r ? `<p class="${r.value < 0.5 ? 'bad' : 's'}">${ATE[Number(r.value)]}. Anotó ${esc(c.d.members.find((m) => m.id === r.created_by)?.name)}</p>` : ''}`, btn('ate', x.id, r ? 'Corregir' : '¿Cuánto comió?')) }).join('')}
  ${row(`<b>Líquidos: ${glasses.length} de ${d.gl || GLASSES} vasos</b><p class="s">Cuentan agua, leche, jugo, té y sopa.</p>`, `<div class="btns">${btn('glass', p.id, 'Sumar un vaso', 'go')}${mine ? btn('glassback', p.id, 'Sacar uno') : ''}</div>`)}<div class="btns">${btn('diet', p.id, 'Plan, peso y consejos')}</div>`
}
export function renderDiet(c) {
  const people = c.d.people.filter((p) => c.see(p.id))
  const html = people.map((p) => block(p, c, people.length > 1)).join('')
  return html ? `<section id="dieta"><h2>Comida y bebida de hoy</h2>${html}</section>` : ''
}
const log = (c, person, kind, value, item = null, day = c.today, event = crypto.randomUUID()) => api.logIntake({ event, person, day, kind, item, value })

export const dietActions = {
  ate(i, c) {
    const x = c.d.diet_items.find((y) => y.id === i)
    open(`${esc(x.name)}: ¿cuánto comió?`, `<div class="btns">${[[1, 'Todo'], [0.5, 'La mitad'], [0.25, 'Poco'], [0, 'Nada']].map(([v, l]) => btn('ate2', `${i}|${v}`, l)).join('')}</div>`)
    return 'keep'
  },
  async ate2(i, c) {
    const [item, v] = i.split('|')
    await log(c, c.d.diet_items.find((x) => x.id === item).person_id, 'comida', Number(v), item)
    close()
    if (Number(v) < 0.5) say('Anotado. Ofrecele algo más en un rato. Si sigue comiendo muy poco o no toma líquido, hablá con el médico hoy.', 12000)
  },
  glass: (i, c) => log(c, i, 'vaso', 1),
  async glassback(i, c) {
    const l = c.d.intake.filter((x) => x.person_id === i && x.day === c.today && x.kind === 'vaso' && (c.manage || x.created_by === c.d.me.id)).sort((a, b) => b.created_at.localeCompare(a.created_at))
    if (l[0]) await api.remove('intake', l[0].id)
  },
  diet(i, c) {
    const p = find(c, i), d = p.diet ?? {}, w = weights(c, p), l = items(c, p)
    open('Alimentación de ' + esc(p.name), `${loss(c, p)}${d.by ? `<p><b>Lo indicó:</b> ${esc(d.by)}</p>` : ''}${c.manage ? `<div class="btns">${l.length ? '' : btn('dietbase', i, 'Usar un plan de base', 'go')}${btn('dietnotes', i, 'Indicaciones y líquidos')}</div>` : ''}
    ${c.editMeds ? `<h3 style="margin-top:16px">Comidas del plan</h3>${l.map((x) => row(`<b>${x.time} ${esc(x.name)}</b>`, btn('dietitem', x.id, 'Editar'))).join('')}<div class="btns">${btn('dietitem', '|' + i, 'Agregar comida')}</div>` : ''}
    <h3 style="margin-top:16px">Peso</h3>${w.slice(0, 8).map((x) => row(`<b>${kg(x.value)}</b><p class="s">${long(x.day)}</p>`, c.manage || x.created_by === c.d.me.id ? btn('weightdel', x.id, 'Quitar') : '')).join('') || '<p class="s">Todavía no hay registros.</p>'}<div class="btns">${btn('weight', i, 'Anotar peso')}</div>
    <h3 style="margin-top:16px">Consejos</h3><ul style="padding-left:22px">${TIPS.map((t) => `<li>${t}</li>`).join('')}</ul><p><b>Consultá antes de seguir si:</b></p><ul style="padding-left:22px">${RISKS.map((t) => `<li>${t}</li>`).join('')}</ul><p class="s">Son consejos generales. Si el médico o nutricionista indicó otra cosa, seguí eso.</p>`)
    return 'keep'
  },
  dietbase(i, c) {
    const p = find(c, i)
    form('Plan de base', `<p><b>No es una dieta indicada.</b> Es una base general para un adulto, para arrancar con algo ordenado. Si tiene desnutrición, las cantidades las tiene que definir un médico o nutricionista.</p><p><b>No la uses sin consultar si:</b></p><ul style="padding-left:22px">${RISKS.map((t) => `<li>${t}</li>`).join('')}</ul><p>Después de muchos días comiendo muy poco, aumentar la comida de golpe puede ser peligroso.</p><label class="c"><input id="f-safe" name="safe" type="checkbox" required>Leí la lista y nada de esto le pasa, o ya lo consulté</label>`, 'Cargar el plan', async () => {
      for (const [time, name, detail] of BASE) if (!items(c, p).some((x) => x.time === time)) await api.insert('diet_items', { family_id: p.family_id, person_id: i, time, name, detail })
      say('Plan cargado. Podés cambiar cada comida.')
    })
    return 'keep'
  },
  dietnotes(i, c) {
    const p = find(c, i), d = p.diet ?? {}
    form('Indicaciones y líquidos', `<label>Indicaciones<textarea id="f-ind" name="ind" maxlength="1000" placeholder="Textura, qué evitar, suplementos indicados">${esc(d.ind)}</textarea></label><label>Quién lo indicó y cuándo<input id="f-by" name="by" maxlength="160" value="${esc(d.by)}" placeholder="Vacío si todavía nadie lo indicó"></label><label>Vasos de líquido por día<input id="f-gl" name="gl" type="number" min="1" max="20" value="${Number(d.gl) || GLASSES}" required></label><p class="s">8 vasos es la recomendación general para adultos. Si el médico le limitó los líquidos, poné lo que indicó.</p>`, 'Guardar',
      (f) => api.update('people', i, { diet: { ind: f.get('ind').trim(), by: f.get('by').trim(), gl: Number(f.get('gl')) } }))
    return 'keep'
  },
  dietitem(i, c) {
    const x = c.d.diet_items.find((y) => y.id === i), person = x?.person_id ?? i.slice(1)
    form(x ? 'Editar comida' : 'Agregar comida', `<label>Qué comida es<input id="f-n" name="n" required maxlength="80" value="${esc(x?.name)}"></label><label>Hora${hours('t', x?.time ?? '', 'f-t')}</label><label>Qué darle<textarea id="f-de" name="de" maxlength="1000">${esc(x?.detail)}</textarea></label>${x ? `<div class="btns">${btn('dietdel', i, 'Quitar')}</div>` : ''}`, 'Guardar', (f) => {
      const v = { name: f.get('n').trim(), time: f.get('t'), detail: f.get('de').trim() }
      return x ? api.update('diet_items', i, v) : api.insert('diet_items', { ...v, family_id: c.d.me.family_id, person_id: person })
    })
    return 'keep'
  },
  dietdel(i) { ask('¿Quitar esta comida del plan?', 'Se borra para todos.', 'dietdel2', i, 'Sí, quitar'); return 'keep' },
  async dietdel2(i) { await api.remove('diet_items', i); close() },
  weight(i, c) {
    const event = crypto.randomUUID()
    form('Anotar peso', `<label>Peso en kilos<input id="f-kg" name="kg" inputmode="decimal" required placeholder="45,5"></label><label>Fecha<input id="f-d" name="d" type="date" value="${c.today}" max="${c.today}" required></label>`, 'Guardar', (f) => {
      const v = Number(f.get('kg').trim().replace(',', '.'))
      if (!(v >= 15 && v <= 250)) throw new api.ApiError('Escribí el peso en kilos. Por ejemplo: 45,5.')
      return log(c, i, 'peso', v, null, f.get('d'), event)
    })
    return 'keep'
  },
  weightdel(i) { ask('¿Quitar este peso?', 'Se borra para todos.', 'weightdel2', i, 'Sí, quitar'); return 'keep' },
  async weightdel2(i) { await api.remove('intake', i); close() },
}
