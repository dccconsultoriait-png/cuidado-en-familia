// Reglas puras: sin red ni pantalla. Fechas 'YYYY-MM-DD', horas 'HH:MM'.
export const STEPS = ['Sacar turno', 'Presentar', 'Autorizado', 'Recibido']
const LEAD_DAYS = [30, 15, 0, 0]

const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)) }
const format = (d) => d.toISOString().slice(0, 10)

export function addDays(date, n) {
  const d = parse(date)
  d.setUTCDate(d.getUTCDate() + n)
  return format(d)
}

export function addMonths(date, n) {
  const d = parse(date)
  const day = d.getUTCDate()
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n + 1, 0))
  last.setUTCDate(Math.min(day, last.getUTCDate()))
  return format(last)
}

export const weekday = (date) => parse(date).getUTCDay()
export const daysBetween = (from, to) => Math.round((parse(to) - parse(from)) / 864e5)

export const dailyTotal = (times) => times.reduce((sum, t) => sum + Number(t.qty), 0)

export function daysLeft(stock, times) {
  const total = dailyTotal(times)
  return total > 0 ? Math.floor(Number(stock) / total + 1e-9) : null
}

export function nextStep({ due, done }) {
  if (!due || done.length >= STEPS.length) return null
  return { step: STEPS[done.length], date: addDays(due, -LEAD_DAYS[done.length]) }
}

export function completeStep({ due, cycleMonths, done }, date) {
  const steps = [...done, date]
  if (steps.length < STEPS.length) return { due, done: steps, closed: false }
  return cycleMonths ? { due: addMonths(due, cycleMonths), done: [], closed: true } : { due, done: steps, closed: true }
}

// Día y hora en Argentina, sin importar cómo esté configurado el celular.
export function nowAR(date = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(date).map((x) => [x.type, x.value]))
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }
}

// Quién está de guardia. Sin "time", quién cuida ese día. En feriado cuentan solo las guardias de feriado.
export function onShift(shifts, holidays, person, day, time) {
  const holiday = holidays.includes(day)
  return shifts.filter((s) => s.person_id === person && (holiday ? s.on_holidays : s.weekdays.includes(weekday(day))) &&
    (!time || (time >= s.from_time && time < s.to_time)))
}
export const LATE_MINUTES = 20
export const minutes = (time) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

// "12.500" son doce mil quinientos. Devuelve null si no se entiende.
// Baja de peso de 5% o más contra el mayor registro de los últimos 6 meses.
export function weightAlert(list) {
  if (!list.length) return null
  const last = list.reduce((a, b) => (b.day > a.day ? b : a))
  const top = list.filter((x) => x.day <= last.day && daysBetween(x.day, last.day) <= 183).reduce((a, b) => (Number(b.value) > Number(a.value) ? b : a))
  const lost = Number(top.value) - Number(last.value), share = lost / Number(top.value)
  return share >= 0.05 - 1e-9 ? { lost: Math.round(lost * 10) / 10, percent: Math.round(share * 100), since: top.day } : null
}
// Celular argentino a 10 números (área + número), como lo escriba la persona.
export function parsePhone(text) {
  let n = String(text).replace(/\D/g, '')
  if (n.length > 11) n = n.replace(/^549?/, '')
  n = n.replace(/^0/, '')
  if (n.length === 12) n = n.replace(/^(\d{2,4}?)15/, '$1')
  return /^\d{10}$/.test(n) && !n.startsWith('15') ? n : null
}
export function parseMoney(text) {
  const s = String(text).replace(/[$\s]/g, '')
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s) || /^\d+,\d{1,2}$/.test(s)) return Number(s.replaceAll('.', '').replace(',', '.'))
  return /^\d+(\.\d{1,2})?$/.test(s) ? Number(s) : null
}
export const toPay = (price, coverage) => Math.round(price * (100 - coverage)) / 100
export function spending(purchases) {
  const months = {}
  for (const p of purchases) {
    const m = (months[p.day.slice(0, 7)] ??= { month: p.day.slice(0, 7), total: 0, people: {}, meds: {} })
    const paid = Number(p.paid)
    m.total += paid
    m.people[p.person_id] = (m.people[p.person_id] ?? 0) + paid
    m.meds[p.med_id] = (m.meds[p.med_id] ?? 0) + paid
  }
  return Object.values(months).sort((a, b) => b.month.localeCompare(a.month))
}
