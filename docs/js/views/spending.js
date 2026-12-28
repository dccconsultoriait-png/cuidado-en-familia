import * as api from '../api.js'
import { parseMoney, spending, toPay } from '../rules.js'
import { $, ask, btn, close, esc, form, long, qty, row, say } from '../ui.js'
const money = (n) => '$ ' + Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 })
const plain = (n) => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 })
const monthName = (m) => new Date(m + '-15T12:00:00Z').toLocaleDateString('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
export const coverageText = (n) => (n === 100 ? 'Cubre el 100%' : n === 0 ? 'La obra social no lo cubre' : `Cubre el ${n}%`)
export function coverageSelect(value = 100) {
  const l = [...new Set([100, 80, 70, 60, 50, 40, 0, value])].sort((a, b) => b - a)
  return `<select id="f-cov" name="cov">${l.map((n) => `<option value="${n}" ${n === value ? 'selected' : ''}>${n === 0 ? 'No lo cubre' : n + '%'}</option>`).join('')}</select>`
}

export function renderSpending(c) {
  if (c.role === 'cuidadora') return ''
  const list = c.d.purchases.filter((p) => c.see(p.person_id))
  const months = spending(list)
  const med = (id) => c.d.allMeds.find((m) => m.id === id)
  const year = c.today.slice(0, 4)
  const total = months.filter((m) => m.month.startsWith(year)).reduce((s, m) => s + m.total, 0)
  const lines = (o, name) => Object.entries(o).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<p>${esc(name(k))}: <b>${money(v)}</b></p>`).join('')
  return `<section id="gastos"><h2>Gastos en remedios</h2>${total ? `<p>En ${year} se pagaron <b>${money(total)}</b></p>` : ''}${months.map((m, i) => `<details ${i ? '' : 'open'} class="tr"><summary><b>${monthName(m.month)}: ${money(m.total)}</b></summary>${c.S.p === 'todos' ? lines(m.people, c.person) : ''}<h3 style="margin-top:12px">Por remedio</h3>${lines(m.meds, (k) => med(k)?.name ?? 'Remedio') || '<p class="s">Sin costo este mes.</p>'}
  <h3 style="margin-top:12px">Compras</h3>${list.filter((p) => p.day.startsWith(m.month)).sort((a, b) => b.day.localeCompare(a.day)).map((p) => row(`<b>${esc(med(p.med_id)?.name)}, ${esc(c.person(p.person_id))}</b><p>Se pagó ${money(p.paid)}</p><p class="s">${long(p.day)}. ${esc(qty(p.qty, med(p.med_id)?.unit))}. Precio ${money(p.price)}. ${coverageText(p.coverage)}</p>`, c.editMeds ? btn('buydel', p.id, 'Quitar') : '')).join('')}</details>`).join('') || '<p>No hay gastos cargados.</p>'}</section>`
}

// Al cambiar precio o cobertura se recalcula lo pagado, salvo que ya se haya corregido a mano.
export function suggestPaid(e) {
  if (e.target.id === 'f-paid') e.target.dataset.manual = '1'
  if (!['f-price', 'f-cov'].includes(e.target.id) || !$('f-paid') || $('f-paid').dataset.manual) return
  const price = parseMoney($('f-price').value)
  $('f-paid').value = price === null ? '' : plain(toPay(price, Number($('f-cov').value)))
}
const amount = (text, what) => {
  const n = String(text).trim() === '' ? 0 : parseMoney(text)
  if (n === null) throw new Error(`Revisá el monto de "${what}". Ejemplo: 12.500`)
  return n
}
export const spendingActions = {
  buy(i, c) {
    const m = c.d.meds.find((x) => x.id === i)
    form('Compra de ' + esc(m.name), `<label>Cuánto entró (${esc(m.unit)})<input id="f-q" name="q" type="number" min="0.05" step="any" inputmode="decimal" required></label><label>Fecha<input id="f-d" name="d" type="date" value="${c.today}" max="${c.today}" required></label><label>Cuánto cubrió la obra social (PAMI u otra)${coverageSelect(m.coverage)}</label><label>Precio total, sin descuento<input id="f-price" name="price" inputmode="decimal" placeholder="Ej.: 12.500"></label><label>Lo que pagaste<input id="f-paid" name="paid" inputmode="decimal" placeholder="0"></label><p class="s">Se calcula solo. Si pagaste otro monto, corregilo.</p>`, 'Guardar compra', async (f) => {
      const cov = Number(f.get('cov'))
      const price = amount(f.get('price'), 'Precio total')
      const paid = amount(f.get('paid'), 'Lo que pagaste')
      if (cov < 100 && !price && !paid) throw new Error('Falta cargar el monto: este remedio no está cubierto al 100%.')
      await api.buyMed({ med: m.id, qty: Number(f.get('q')), day: f.get('d'), price, coverage: cov, paid })
      say('Compra guardada y stock actualizado.')
    })
    return 'keep'
  },
  buydel(i) { ask('¿Quitar esta compra?', 'Se borra el gasto y se descuenta del stock lo que había sumado.', 'buydel2', i, 'Sí, quitar'); return 'keep' },
  async buydel2(i) { await api.undoPurchase(i); close() },
}
