// Único lugar que habla con Supabase.
import { SUPABASE_KEY, SUPABASE_URL } from './config.js'
import { addDays } from './rules.js'

const client = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY)

export class ApiError extends Error {
  constructor(message, offline) { super(message); this.offline = offline }
}
function check({ data, error, status }) {
  if (!error) return data
  const offline = status === 0 || status >= 500 || /failed to fetch|networkerror|load failed/i.test(error.message)
  const denied = /row-level security|permission denied/i.test(error.message)
  throw new ApiError(offline ? 'No hay conexión. No se guardó.' : denied ? 'No tenés permiso para hacer eso.' : error.message, offline)
}

export const session = async () => (await client.auth.getSession()).data.session
export async function signIn(email, password) {
  const { error } = await client.auth.signInWithPassword({ email, password })
  if (error) throw new ApiError(/invalid login/i.test(error.message) ? 'El email o la contraseña no coinciden' : 'No se pudo ingresar. Probá de nuevo.')
}
export async function signUp(email, password, token) {
  const { error } = await client.functions.invoke('unirse', { body: { email, password, token } })
  if (error) {
    const body = await error.context?.json?.().catch(() => null)
    throw new ApiError(body?.error ?? 'No hay conexión. Probá de nuevo.')
  }
  await signIn(email, password)
  await rpc('accept_invite', { token })
}
export async function changePassword(password) {
  const { error } = await client.auth.updateUser({ password })
  if (error) throw new ApiError(error.code === 'same_password' ? 'Esa ya es tu contraseña. Podés usarla para ingresar.' : 'No se pudo cambiar. Cerrá sesión, ingresá de nuevo y probá otra vez.')
}
export const signOut = () => client.auth.signOut()

const rpc = async (name, args) => check(await client.rpc(name, args))
export const giveDose = (d) => rpc('give_dose', { med: d.med, day: d.day, at: d.time, given_at: d.given_at })
export const undoDose = (dose) => rpc('undo_dose', { dose })
export const buyMed = (p) => rpc('buy_med', p)
export const undoPurchase = (purchase) => rpc('undo_purchase', { purchase })
export const saveMed = (payload) => rpc('save_med', { payload })
export const completeStep = (procedure, done_on, expected) => rpc('complete_step', { procedure, done_on, expected })
export const undoStep = (procedure) => rpc('undo_step', { procedure })
export const createInvite = (family, name, role, person_ids) => rpc('create_invite', { family, name, role, person_ids })
export const revokeMember = (member) => rpc('revoke_member', { member })

export const logProgress = (args) => rpc('log_progress', args)
export const logIntake = (args) => rpc('log_intake', args)
export const logEvent = ({ event, person, kind, at, note }) => rpc('log_event', { event, person, kind, at, note })
export const dropEvent = (event) => rpc('drop_event', { event })
export const pushKey = () => rpc('push_key', {})
export const saveSubscription = (s) => rpc('save_subscription', s)
export const dropSubscription = (endpoint) => rpc('drop_subscription', { endpoint })
export const pushStatus = (family) => rpc('push_status', { family })
export async function testPush() {
  const { data, error } = await client.functions.invoke('avisos', { body: {} })
  if (error) throw new ApiError('No se pudo mandar la prueba. Revisá la conexión.')
  return data.status
}

export const insert = async (table, values) => check(await client.from(table).insert(values).select('id'))
const touched = (rows) => { if (!rows?.length) throw new ApiError('No tenés permiso para hacer eso.') }
export const update = async (table, id, values) => touched(check(await client.from(table).update(values).eq('id', id).select('id')))
export const remove = async (table, id) => touched(check(await client.from(table).delete().eq('id', id).select('id')))

const TABLES = ['families', 'members', 'member_people', 'people', 'meds', 'med_times', 'appointments', 'therapies', 'sessions', 'procedures', 'procedure_steps', 'procedure_notes', 'documents', 'shifts', 'holidays', 'tasks', 'purchases', 'contacts', 'diet_items']
export async function load(today) {
  const s = await session()
  if (!s) return null
  const get = async (t, q = client.from(t).select('*')) => [t, check(await q)]
  const d = Object.fromEntries(await Promise.all([
    ...TABLES.map((t) => get(t)), get('doses', client.from('doses').select('*').gte('day', addDays(today, -2))),
    get('intake', client.from('intake').select('*').gte('day', addDays(today, -1))), get('weights', client.from('intake').select('*').eq('kind', 'peso').gte('day', addDays(today, -190))),
    get('diary', client.from('diary').select('*').gte('happened_at', addDays(today, -365)))]))
  d.me = d.members.find((m) => m.user_id === s.user.id && m.active)
  const hhmm = (x) => ({ ...x, time: x.time.slice(0, 5) })
  d.doses = d.doses.map(hhmm)
  d.therapies = d.therapies.map(hhmm)
  d.diet_items = d.diet_items.map(hhmm)
  d.allMeds = d.meds
  d.meds = d.meds.filter((m) => m.active).map((m) => ({ ...m, times: d.med_times.filter((t) => t.med_id === m.id).map(hhmm).sort((a, b) => a.time.localeCompare(b.time)) }))
  d.shifts = d.shifts.map((x) => ({ ...x, from_time: x.from_time.slice(0, 5), to_time: x.to_time.slice(0, 5) }))
  d.procedures = d.procedures.map((p) => ({ ...p, cycleMonths: p.cycle_months, done: d.procedure_steps.filter((x) => x.procedure_id === p.id && x.cycle === p.cycle).sort((a, b) => a.step - b.step).map((x) => x.done_on) }))
  return d
}

const BUCKET = 'papeles'
export async function uploadFile(path, file) { check(await client.storage.from(BUCKET).upload(path, file, { contentType: file.type })) }
export const removeFile = (path) => client.storage.from(BUCKET).remove([path])
export const fileUrl = async (path) => check(await client.storage.from(BUCKET).createSignedUrl(path, 60)).signedUrl
