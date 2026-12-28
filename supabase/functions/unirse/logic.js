// Crea la cuenta solo si la invitación existe, no se usó y no venció.
export async function sha256(text) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('')
}
export async function join(input, { inviteValid, createUser }) {
  const { email, password, token } = input ?? {}
  const mail = typeof email === 'string' ? email.trim().toLowerCase() : ''
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail) || typeof password !== 'string' || password.length < 8 || password.length > 72) {
    return { status: 400, body: { error: 'Revisá el email y usá una contraseña de al menos 8 letras o números.' } }
  }
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token) || !(await inviteValid(await sha256(token)))) {
    return { status: 403, body: { error: 'Esta invitación ya no sirve. Pedí una nueva.' } }
  }
  const r = await createUser(mail, password)
  return r === 'error' ? { status: 500, body: { error: 'No se pudo crear la cuenta. Probá de nuevo.' } } : { status: 200, body: { ok: true } }
}
