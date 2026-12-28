import { createClient } from 'npm:@supabase/supabase-js@2'
import { join } from './logic.js'

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
const headers = { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type' }

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers })
  const input = await req.json().catch(() => null)
  const { status, body } = await join(input, {
    async inviteValid(hash: string) {
      const { data } = await admin.from('invites').select('id').eq('token_hash', hash).is('used_at', null).gt('expires_at', new Date().toISOString()).maybeSingle()
      return !!data
    },
    async createUser(email: string, password: string) {
      const { error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
      return !error ? 'ok' : error.code === 'email_exists' ? 'exists' : 'error'
    },
  })
  return new Response(JSON.stringify(body), { status, headers })
})
