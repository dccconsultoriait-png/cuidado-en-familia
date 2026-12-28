import * as api from '../api.js'
import { disablePush, enablePush, pushState } from '../push.js'
import { nowAR } from '../rules.js'
import { btn, esc, open, row, say, short } from '../ui.js'
const when = (iso) => { const n = nowAR(new Date(iso)); return `${short(n.day)} a las ${n.time} h` }
const STATE = {
  on: () => `<p><b>✓ Activados en este celular</b></p><div class="btns">${btn('pushtest', '', 'Mandarme una prueba', 'go')}${btn('pushoff', '', 'Desactivar')}</div>`,
  off: () => `<p>Este celular todavía no recibe avisos.</p><div class="btns">${btn('pushon', '', 'Activar avisos', 'go')}</div>`,
  denied: () => '<p class="bad">Los avisos están bloqueados en este celular.</p><p>Abrí los ajustes del celular, buscá las notificaciones de esta app o del navegador, y permitilas. Después volvé a esta pantalla.</p>',
  install: () => '<p>En iPhone, primero hay que agregar la app a la pantalla de inicio:</p><ol><li>Abrí esta página en Safari.</li><li>Tocá Compartir y después "Agregar a inicio".</li><li>Abrí la app desde el ícono nuevo e ingresá.</li><li>Volvé acá y activá los avisos.</li></ol>',
  unsupported: () => '<p>Este navegador no permite avisos. Probá con Chrome en Android o Safari en iPhone.</p>',
}
export const pushBanner = (c) => (c.S.push && c.S.push !== 'on' ? `<div class="row"><div><b>Este celular no recibe avisos</b></div>${btn('notices', '', 'Activar', 'go')}</div>` : '')

async function show(c) {
  const state = await pushState()
  c.S.push = state
  const st = await api.pushStatus(c.d.me.family_id)
  const name = (id) => c.d.members.find((m) => m.id === id)?.name ?? ''
  const missing = st.devices && Object.entries(st.devices).filter(([, n]) => !n).map(([id]) => name(id))
  const stopped = !st.last_run || Date.now() - new Date(st.last_run) > 10 * 60000
  open('Avisos', `${STATE[state]()}
  <h3 style="margin-top:24px">Último aviso que te mandamos</h3><p>${st.last ? `${esc(st.last.title)}<br><span class="s">${when(st.last.at)}</span>` : 'Todavía ninguno.'}</p>
  ${stopped ? '<p class="bad">El sistema de avisos está detenido. Usá una alarma común hasta que vuelva.</p>' : ''}
  ${missing ? `<div id="sin-avisos"><h3 style="margin-top:24px">Sin avisos activados</h3>${missing.map((n) => `<p>${esc(n)}</p>`).join('') || '<p>Todos los tienen activados.</p>'}</div>` : ''}
  ${st.problems?.length ? `<h3 style="margin-top:24px">No llegaron, último día</h3>${st.problems.slice(0, 10).map((x) => row(`<b>${esc(name(x.member))}</b><p>${esc(x.title)}</p><p class="s">${when(x.at)}. ${x.status === 'fallido' ? 'Falló el envío' : 'Sin celular activado'}</p>`)).join('')}` : ''}
  <p class="s" style="margin-top:24px">Un celular apagado, en silencio o sin señal puede no avisar. Mantené el pastillero y una alarma común.</p>`)
}
export const noticeActions = {
  async notices(_, c) { await show(c); return 'keep' },
  async pushon(_, c) { await enablePush(c.d.me.family_id); await show(c); return 'draw' },
  async pushoff(_, c) { await disablePush(); await show(c); return 'draw' },
  async pushtest() {
    const r = await api.testPush()
    say(r === 'enviado' ? 'Prueba enviada. Te tiene que llegar en unos segundos.' : r === 'repetido' ? 'Ya mandamos una prueba recién. Esperá un minuto.' : 'No se pudo mandar la prueba. Desactivá los avisos y activalos de nuevo.', 10000)
    return 'keep'
  },
}
