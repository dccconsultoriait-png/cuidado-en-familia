import { createClient } from 'npm:@supabase/supabase-js@2'
import * as webpush from 'npm:web-push@4.0.0'
import { handle } from './logic.js'

const url = Deno.env.get('SUPABASE_URL')!
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const headers = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type' }

async function rpc(name: string, args = {}) {
  const { data, error } = await admin.rpc(name, args)
  if (error) throw new Error(`${name}: ${error.message}`)
  return data
}
// Las claves se crean solas la primera vez y no salen de la base.
let keys: { publicKey: string; privateKey: string } | undefined
async function vapid() {
  if (keys) return keys
  let c = await rpc('push_settings')
  if (!c.public_key) {
    const k = webpush.generateVAPIDKeys()
    await rpc('set_push_keys', { public_key: k.publicKey, private_key: k.privateKey })
    c = await rpc('push_settings')
  }
  return (keys = { publicKey: c.public_key, privateKey: c.private_key })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers })
  try {
    const { status, body } = await handle({
      secret: req.headers.get('x-cron-secret'),
      token: req.headers.get('authorization')?.replace(/^Bearer /i, ''),
    }, {
      rpc,
      async userOf(token: string) { return (await admin.auth.getUser(token)).data.user?.id ?? null },
      async send(d: { endpoint: string; p256dh: string; auth: string }, n: { key: string; title: string; body: string }) {
        try {
          const r = webpush.generateRequestDetails({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, JSON.stringify({ key: n.key, title: n.title, body: n.body }),
            { vapidDetails: { subject: url, ...(await vapid()) }, TTL: 3600, urgency: 'high' })
          const res = await fetch(r.endpoint, { method: r.method, headers: r.headers, body: r.body, redirect: 'manual', signal: AbortSignal.timeout(10000) })
          return { status: res.status, error: res.ok ? '' : (await res.text()).slice(0, 120) }
        } catch (e) { return { status: 0, error: String(e).slice(0, 120) } }
      },
    }, new Date())
    if (status === 200) await vapid()
    return new Response(JSON.stringify(body), { status, headers })
  } catch (e) {
    console.error(e)
    return new Response(JSON.stringify({ error: 'Error interno' }), { status: 500, headers })
  }
})
