import * as api from '../api.js'
import { $, btn } from '../ui.js'
export const inviteToken = () => location.hash.match(/^#invitar-([0-9a-f]{64})$/)?.[1]
export function renderLogin() {
  const t = inviteToken()
  return `<h2>${t ? 'Te invitaron a cuidar en familia' : 'Ingresar'}</h2>${t ? '<p>Poné tu email y elegí una contraseña de al menos 8 letras o números. Si ya tenés cuenta, usá la misma.</p>' : ''}
  <form id="${t ? 'fm-signup' : 'fm-login'}" style="margin-top:14px"><label>Email<input id="f-email" name="email" type="email" autocomplete="username" required></label>
  <label>Contraseña<input id="f-pass" name="pass" type="password" minlength="8" autocomplete="${t ? 'new-password' : 'current-password'}" required></label>
  <p id="log-err" class="bad" role="alert"></p><button class="go">${t ? 'Entrar a la familia' : 'Ingresar'}</button></form>
  ${t ? '' : `<details style="margin-top:20px"><summary><b>Tengo una invitación</b></summary><form id="fm-invite"><label>Pegá acá el enlace que te mandaron<input id="f-inv" name="inv" required autocomplete="off"></label><p id="inv-err" class="bad" role="alert"></p><button class="go">Usar invitación</button></form><p class="s" style="margin-top:12px">El enlace te lo manda por WhatsApp quien gestiona la familia. No llega por mail.</p></details>`}`
}
export function pasteInvite(form) {
  const t = new FormData(form).get('inv').match(/invitar-([0-9a-f]{64})(?![0-9a-f])/)?.[1]
  if (t) location.hash = 'invitar-' + t
  else $('inv-err').textContent = 'No encuentro la invitación en ese texto. Copiá el enlace completo.'
}
export const renderInactive = () => `<h2>Tu acceso no está activo</h2><p>Pedile una invitación nueva a quien gestiona la familia.</p><div class="btns">${btn('signout', '', 'Salir')}</div>`
export async function submitLogin(form) {
  const d = new FormData(form); const token = inviteToken(); const b = form.querySelector('button')
  b.disabled = true; $('log-err').textContent = ''
  try {
    if (token) { await api.signUp(d.get('email'), d.get('pass'), token); history.replaceState(null, '', location.pathname) } else await api.signIn(d.get('email'), d.get('pass'))
    return true
  } catch (e) { $('log-err').textContent = e.message; b.disabled = false; return false }
}
