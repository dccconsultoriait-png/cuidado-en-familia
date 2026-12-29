// Qué avisar y a quién. Lo usa el servidor cada minuto. Los textos se ven con la pantalla bloqueada:
// nunca llevan nombres de remedios, trámites ni especialidades.
import { addDays, daysBetween, daysLeft, LATE_MINUTES, minutes, nowAR, onShift } from './rules.js'

const CATCH_UP = 60 // minutos que se recuperan si el servidor estuvo caído
const MORNING = '09:00'
const STOCK_DAYS = 10
const REARM_DAYS = 12 // margen para que deshacer una toma no repita el aviso
const LEADS = [[30, 1, 'Hay que sacar el turno. Faltan 30 días para el vencimiento.'], [15, 2, 'Hay que presentar el trámite. Faltan 15 días para el vencimiento.'], [0, 4, 'Vence hoy y todavía no está completo.']]

export const stockToReset = (s) => s.meds.filter((m) => daysLeft(m.stock, m.times) > REARM_DAYS).map((m) => `stock:${m.id}`)

export function dueNotifications(s, now) {
  const { day: today, time } = nowAR(now)
  const due = (day, at, delay = 0) => { const age = daysBetween(day, today) * 1440 + minutes(time) - minutes(at) - delay; return age >= 0 && age < CATCH_UP }
  const role = (...r) => s.members.filter((m) => r.includes(m.role)).map((m) => m.id)
  const name = (id) => s.people.find((p) => p.id === id)?.name ?? ''
  const out = []
  const add = (key, memberIds, title, body) => { if (memberIds.length) out.push({ key, memberIds, title, body }) }

  for (const day of [addDays(today, -1), today]) {
    for (const p of s.people) {
      const pending = {}
      for (const m of s.meds) if (m.person_id === p.id) {
        for (const t of m.times) if (!s.doses.some((d) => d.med_id === m.id && d.day === day && d.time === t.time)) pending[t.time] = (pending[t.time] ?? 0) + 1
      }
      for (const [at, n] of Object.entries(pending)) {
        if (due(day, at)) {
          const guard = onShift(s.shifts, s.holidays, p.id, day, at).map((x) => x.member_id).filter((id) => s.members.some((m) => m.id === id))
          add(`toma:${p.id}:${day}:${at}`, guard.length ? [...new Set(guard)] : role('gestor', 'medicacion'), `Remedios de ${p.name}, ${at} h`, `${n === 1 ? 'Hay 1 remedio' : `Hay ${n} remedios`} para dar. Marcalo en la app.`)
        }
        if (due(day, at, LATE_MINUTES)) add(`tarde:${p.id}:${day}:${at}`, role('gestor'), `Toma sin marcar de ${p.name}`, `La de las ${at} h todavía no figura como dada. Consultá antes de darla.`)
      }
    }
  }
  if (!due(today, MORNING)) return out
  for (const m of s.meds) {
    const left = daysLeft(m.stock, m.times)
    if (left !== null && left <= STOCK_DAYS) add(`stock:${m.id}`, role('gestor', 'medicacion'), `Quedan pocos remedios de ${name(m.person_id)}`, left < 1 ? 'Uno no alcanza para hoy.' : `Uno alcanza para ${left === 1 ? '1 día' : `${left} días`}.`)
  }
  for (const p of s.procedures) if (p.due) {
    for (const [lead, steps, text] of LEADS) if (daysBetween(today, p.due) === lead && p.done.length < steps) add(`tramite:${p.id}:${p.due}:${lead}`, role('gestor'), `Trámite de ${name(p.person_id)}`, text)
  }
  for (const p of s.procedures) if (p.remind_on === today && !p.closed) add(`seguir:${p.id}:${today}`, role('gestor'), `Seguimiento de ${name(p.person_id)}`, 'Hoy hay que volver a reclamar un pedido. Mirá Gestiones en la app.')
  for (const a of s.appointments) {
    const at = nowAR(new Date(a.starts_at))
    const lead = daysBetween(today, at.day)
    if (lead === 7 || lead === 1) add(`turno:${a.id}:${at.day}T${at.time}:${lead}`, role('gestor', 'medicacion'), `Turno de ${name(a.person_id)}`, `Es ${lead === 1 ? 'mañana' : 'en 7 días'}, a las ${at.time} h.`)
  }
  return out
}
