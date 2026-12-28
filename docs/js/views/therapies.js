import * as api from '../api.js'
import { ask, btn, close, esc, form, hours, row, WEEK, weekdays } from '../ui.js'
export const renderTherapies = (c) => `<h2>Terapias</h2>${c.editMeds ? btn('ter', '', 'Agregar terapia', 'go') : ''}${c.d.therapies.filter((t) => c.see(t.person_id)).map((t) => {
  const s = c.d.sessions.filter((x) => x.therapy_id === t.id)
  const month = s.filter((x) => x.day.slice(0, 7) === c.today.slice(0, 7)).length
  const today = s.find((x) => x.day === c.today)
  return row(`<b>${esc(t.name)}, ${esc(c.person(t.person_id))}</b><p class="s">${t.weekdays.map((d) => WEEK[d]).join(', ')}, ${t.time} h</p><p>${month} ${month === 1 ? 'sesión' : 'sesiones'} este mes</p>`, `<div class="btns">${today ? btn('sesdel', today.id, '✓ Vino hoy. Deshacer') : btn('ses', t.id, 'Vino hoy')}${c.editMeds ? btn('terdel', t.id, 'Quitar') : ''}</div>`)
}).join('') || '<p>Todavía no hay terapias cargadas.</p>'}`
export const therapyActions = {
  ter(_, c) {
    form('Agregar terapia', `${c.who()}<label>Terapia<input id="f-n" name="n" required placeholder="Kinesiología"></label>${weekdays()}<label>Hora${hours('h', '', 'f-h')}</label>`, 'Guardar terapia', (f) => {
      const w = f.getAll('w').map(Number)
      if (!w.length) throw new Error('Elegí al menos un día')
      return api.insert('therapies', { family_id: c.d.me.family_id, person_id: f.get('p'), name: f.get('n').trim(), weekdays: w, time: f.get('h') })
    })
    return 'keep'
  },
  async ses(i, c) { await api.insert('sessions', { family_id: c.d.me.family_id, therapy_id: i, day: c.today }) },
  async sesdel(i) { await api.remove('sessions', i) },
  terdel(i) { ask('¿Quitar esta terapia?', 'También se borra el registro de sesiones.', 'terdel2', i, 'Sí, quitar'); return 'keep' },
  async terdel2(i) { await api.remove('therapies', i); close() },
}
