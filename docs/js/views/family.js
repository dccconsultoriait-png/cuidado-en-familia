import * as api from '../api.js'
import { $, ask, btn, close, esc, form, hours, long, open, row, say, weekdays, WEEK } from '../ui.js'
const ROLES = { gestor: 'Gestiona todo', medicacion: 'Medicación, agenda y terapias', familia: 'Ve todo y toma tareas', cuidadora: 'Cuidadora' }
const name = (c, id) => c.d.members.find((m) => m.id === id)?.name ?? ''

export const actions = {
  async family(_, c) {
    await c.reload() // puede haber entrado alguien recién
    const d = c.S.d
    if (!d) return 'keep'
    open('Familia', `${d.members.filter((m) => m.active).map((m) => row(`<b>${esc(m.name)}</b><p class="s">${ROLES[m.role]}${m.role === 'cuidadora' ? ' de ' + d.member_people.filter((x) => x.member_id === m.id).map((x) => esc(c.person(x.person_id))).join(' y ') : ''}</p>`, m.id === d.me.id ? '' : btn('revoke', m.id, 'Quitar acceso'))).join('')}
    <div class="btns">${btn('invite', '', 'Invitar', 'go')}</div>
    <h3 style="margin-top:24px">Guardias</h3>${d.shifts.map((s) => row(`<b>${esc(name(c, s.member_id))}, cuida a ${esc(c.person(s.person_id))}</b><p class="s">${s.weekdays.map((w) => WEEK[w]).join(', ')}${s.on_holidays ? (s.weekdays.length ? ' y ' : '') + 'feriados' : ''}, de ${s.from_time} a ${s.to_time} h</p>`, btn('shiftdel', s.id, 'Quitar'))).join('') || '<p class="s">Todavía no hay guardias.</p>'}<div class="btns">${btn('shift', '', 'Agregar guardia')}</div>
    <h3 style="margin-top:24px">Feriados</h3>${d.holidays.slice().sort((a, b) => a.day.localeCompare(b.day)).filter((h) => h.day >= c.today).map((h) => row(long(h.day), btn('holdel', h.id, 'Quitar'))).join('') || '<p class="s">Todavía no hay feriados cargados.</p>'}<div class="btns">${btn('hol', '', 'Agregar feriado')}</div>`)
    return 'keep'
  },
  invite(_, c) {
    form('Invitar', `<label>Nombre, como lo van a ver todos<input id="f-name" name="n" required></label><label>Qué puede hacer<select id="f-role" name="r">${Object.entries(ROLES).reverse().map(([k, l]) => `<option value="${k}">${l}</option>`).join('')}</select></label>
    <fieldset><legend>Si es cuidadora, a quién cuida</legend>${c.d.people.map((p) => `<label class="c"><input type="checkbox" name="p" value="${p.id}">${esc(p.name)}</label>`).join('')}</fieldset>`, 'Crear enlace', async (f) => {
      const role = f.get('r')
      const t = await api.createInvite(c.d.me.family_id, f.get('n'), role, role === 'cuidadora' ? f.getAll('p') : [])
      open('Enlace listo', `<p>Mandáselo solo a ${esc(f.get('n'))}. Sirve una vez y vence en 7 días.</p><p id="invite-link" style="overflow-wrap:anywhere">${esc(location.origin + location.pathname)}#invitar-${t}</p><div class="btns">${btn('copylink', '', 'Copiar enlace', 'go')}</div>`)
      return 'keep'
    })
    return 'keep'
  },
  copylink() { navigator.clipboard.writeText($('invite-link').textContent).then(() => say('Enlace copiado. Pegalo en WhatsApp.'), () => say('No se pudo copiar. Mantené apretado el enlace para copiarlo.')); return 'keep' },
  revoke(i, c) { ask('¿Quitar el acceso?', `${esc(name(c, i))} deja de ver los datos y de recibir avisos.`, 'revoke2', i, 'Sí, quitar'); return 'keep' },
  async revoke2(i) { await api.revokeMember(i); close(); say('Acceso quitado.') },
  shift(_, c) {
    form('Agregar guardia', `<label>Quién cuida<select id="f-m" name="m">${c.d.members.filter((m) => m.active).map((m) => `<option value="${m.id}">${esc(m.name)}</option>`).join('')}</select></label>${c.who()}${weekdays()}<label class="c"><input type="checkbox" name="hol">Feriados</label><label>Desde${hours('a', '12:00', 'f-a')}</label><label>Hasta${hours('b', '20:00', 'f-b')}</label>`, 'Guardar guardia', async (f) => {
      const w = f.getAll('w').map(Number)
      if (!w.length && !f.get('hol')) throw new Error('Elegí al menos un día')
      if (f.get('a') >= f.get('b')) throw new Error('La hora de salida tiene que ser después de la de entrada')
      await api.insert('shifts', { family_id: c.d.me.family_id, person_id: f.get('p'), member_id: f.get('m'), weekdays: w, on_holidays: !!f.get('hol'), from_time: f.get('a'), to_time: f.get('b') })
    })
    return 'keep'
  },
  async shiftdel(i) { await api.remove('shifts', i); close() },
  hol(_, c) { form('Agregar feriado', `<label>Fecha<input id="f-d" name="d" type="date" min="${c.today}" required></label>`, 'Guardar', (f) => api.insert('holidays', { family_id: c.d.me.family_id, day: f.get('d') })); return 'keep' },
  async holdel(i) { await api.remove('holidays', i); close() },
}
