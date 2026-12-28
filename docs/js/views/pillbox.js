import * as api from '../api.js'
import { createQueue } from '../queue.js'
import { LATE_MINUTES, minutes, nowAR } from '../rules.js'
import { ask, close, esc, qty, say } from '../ui.js'
export const queue = createQueue(localStorage)

export function pillbox(c) {
  const cells = c.d.meds.filter((m) => c.see(m.person_id)).flatMap((m) => m.times.map((t) => ({ m, t }))).sort((a, b) => a.t.time.localeCompare(b.t.time))
  if (!cells.length) return '<p>Todavía no hay remedios cargados.</p>'
  const wait = queue.pending()
  return `<div class="pill">${cells.map(({ m, t }) => {
    const g = c.d.doses.find((x) => x.med_id === m.id && x.day === c.today && x.time === t.time)
    const w = !g && wait.some((x) => x.med === m.id && x.day === c.today && x.time === t.time)
    const late = !g && !w && minutes(c.time) >= minutes(t.time) + LATE_MINUTES
    const by = g && c.d.members.find((x) => x.id === g.given_by)?.name
    return `<button type="button" class="${g ? 'ok' : w ? 'wait' : late ? 'late' : ''}" data-a="${g ? 'askundo' : 'dose'}" data-i="${g ? g.id : m.id + '|' + t.time}"><b>${t.time}</b>${esc(c.person(m.person_id))}, ${esc(m.name)}<br>${esc(qty(g ? g.qty : t.qty, m.unit))}<em>${g ? `✓ ${esc(by)}, ${nowAR(new Date(g.given_at)).time}` : w ? 'Pendiente de enviar' : late ? 'Sin marcar' : 'Ya se lo di'}</em></button>`
  }).join('')}</div>`
}

export async function flushDoses(member) {
  const { rejected } = await queue.flush(api.giveDose, member)
  if (rejected.length) say(`<b>${rejected.length === 1 ? 'Una toma no se pudo guardar' : 'Hay tomas que no se pudieron guardar'}</b><br>${rejected.map((r) => `${r.dose.time}: ${esc(r.message)}`).join('<br>')}`, 20000)
}
async function give(i, c) {
  const [med, time] = i.split('|')
  const d = { med, day: c.today, time, given_at: new Date().toISOString(), member: c.d.me.id }
  if (queue.pending().some((x) => x.med === med && x.day === c.today && x.time === time)) { say('Ya está marcada. Se envía sola cuando vuelva la señal.'); return 'keep' }
  try {
    const r = await api.giveDose(d)
    if (r.already) say(`<b>Atención: esta toma ya estaba marcada.</b><br>La dio ${esc(r.given_by)} a las ${nowAR(new Date(r.given_at)).time}.`, 15000)
  } catch (e) {
    if (!e.offline) throw e
    queue.add(d)
    say('<b>Sin señal.</b><br>La toma quedó pendiente. Avisá a quien siga: los demás todavía no la ven.', 12000)
    return 'draw'
  }
}
export const pillActions = {
  dose(i, c) {
    const [med, time] = i.split('|')
    if (minutes(time) - minutes(c.time) > 60) {
      const m = c.d.meds.find((x) => x.id === med)
      ask('Todavía falta para esta toma', `Son las ${c.time} y ${esc(m.name)} es a las ${time}. ¿Ya se lo diste?`, 'dosenow', i, 'Sí, ya se lo di')
      return 'keep'
    }
    return give(i, c)
  },
  async dosenow(i, c) { const r = await give(i, c); close(); return r },
  askundo(i) { ask('¿Deshacer esta toma?', 'Solo si se marcó por error. Vuelve a aparecer como no dada y se suma al stock.', 'undose', i, 'Sí, deshacer'); return 'keep' },
  async undose(i) { try { await api.undoDose(i) } finally { close() } },
}
