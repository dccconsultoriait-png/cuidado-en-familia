import { dueNotifications, stockToReset } from '../../../docs/js/notify-rules.js'

// Reserva el aviso antes de enviarlo: así dos corridas nunca lo mandan dos veces.
async function deliver({ rpc, send }, notice, member) {
  if (!(await rpc('claim_notice', { key: notice.key, member, title: notice.title }))) return 'repetido'
  const devices = await rpc('member_subscriptions', { member })
  const results = await Promise.all(devices.map(async (d) => {
    const r = await send(d, notice)
    if (r.status === 404 || r.status === 410) await rpc('forget_subscription', { endpoint: d.endpoint })
    return r
  }))
  const ok = results.some((r) => r.status >= 200 && r.status < 300)
  const failed = results.filter((r) => ![404, 410].includes(r.status))
  const status = ok ? 'enviado' : failed.length ? 'reintentar' : 'sin_celular'
  await rpc('finish_notice', { key: notice.key, member, status, error: ok ? null : failed.map((r) => `${r.status} ${r.error ?? ''}`.trim()).join('; ').slice(0, 300) || null })
  return status
}

export async function runNotices(deps, now) {
  const jobs = []
  for (const s of await deps.rpc('notify_state')) {
    const keys = stockToReset(s).filter((k) => s.stock_keys.includes(k))
    if (keys.length) await deps.rpc('reset_notices', { keys })
    for (const n of dueNotifications(s, now)) for (const member of n.memberIds) jobs.push(deliver(deps, n, member))
  }
  const failed = (await Promise.allSettled(jobs)).filter((r) => r.status === 'rejected')
  if (failed.length) throw failed[0].reason
  await deps.rpc('notices_ran')
}

export async function handle({ secret, token }, deps, now) {
  if (secret) {
    if (secret !== (await deps.rpc('push_settings')).cron_secret) return { status: 401, body: { error: 'Sin permiso' } }
    await runNotices(deps, now)
    return { status: 200, body: { ok: true } }
  }
  const user = token ? await deps.userOf(token) : null
  const member = user && (await deps.rpc('member_of', { person: user }))
  if (!member) return { status: 401, body: { error: 'Sin permiso' } }
  const status = await deliver(deps, { key: `prueba:${now.toISOString().slice(0, 16)}`, title: 'Aviso de prueba', body: 'Los avisos funcionan en este celular.' }, member)
  return { status: 200, body: { status } }
}
