import * as api from '../api.js'
import { guide } from './alert.js'
import { urgentButtons } from './contacts.js'
import { btn, esc, form, open, row, say } from '../ui.js'
const FIELDS = [['obra', 'Obra social y número de afiliada'], ['medico', 'Médico de cabecera y teléfono'], ['alergias', 'Alergias'], ['diagnostico', 'Diagnóstico para informar en la guardia'], ['hospital', 'Hospital de preferencia'], ['contacto', 'A quién llamar de la familia'], ['plan', 'Plan indicado por el médico']]
export const emergencyActions = {
  sos(_, c) {
    open('Emergencia', `<div class="call">${[['107', 'Ambulancia'], ['911', 'Emergencias'], ['100', 'Bomberos']].map(([n, l]) => `<a href="tel:${n}"><b>${n}</b>${l}</a>`).join('')}</div><p class="s">El 107 y el 911 dependen de la zona. Confirmá cuál atiende en la tuya.</p>${urgentButtons(c)}<h3 style="margin-top:16px">Si hay una convulsión</h3><ol style="padding-left:22px"><li>Mirá la hora en que empezó.</li><li>Alejá lo que pueda golpear y poné algo blando bajo la cabeza.</li><li>Ponela de costado. No la sujetes ni le pongas nada en la boca.</li><li>Llamá a emergencias si dura 5 minutos o más, si se repite, si le cuesta respirar o si no se recupera.</li></ol><p>Si el neurólogo dejó un plan propio, seguí ese.</p>
    ${c.d.people.map((p) => `<h3 style="margin-top:20px">${esc(p.name)}</h3>${p.alert === 'alerta' ? guide() : ''}${FIELDS.map(([k, l]) => row(`<b>${l}</b><p class="${p.emergency[k] ? '' : 's'}">${esc(p.emergency[k] || 'Falta cargar')}</p>`)).join('')}${row(`<b>Medicación actual</b>${c.d.meds.filter((m) => m.person_id === p.id).map((m) => `<p>${esc(m.name)} ${esc(m.strength)}: ${m.times.map((t) => `${t.time} h`).join(', ')}</p>`).join('') || '<p class="s">Falta cargar</p>'}`)}${c.manage ? `<div class="btns">${btn('sosedit', p.id, 'Editar ficha')}</div>` : ''}`).join('')}`)
    return 'keep'
  },
  sosedit(i, c) {
    const p = c.d.people.find((x) => x.id === i)
    form('Ficha de ' + esc(p.name), FIELDS.map(([k, l]) => `<label>${l}<textarea id="f-${k}" name="${k}">${esc(p.emergency[k])}</textarea></label>`).join('') + `<label>Botón del día a día<select id="f-alert" name="alert"><option value="convulsion">Convulsión</option><option value="alerta" ${p.alert === 'alerta' ? 'selected' : ''}>Señal de alarma (memoria o deterioro cognitivo)</option></select></label>`, 'Guardar ficha', async (f) => {
      await api.update('people', p.id, { alert: f.get('alert'), emergency: Object.fromEntries(FIELDS.map(([k]) => [k, f.get(k).trim()])) })
      say('Ficha guardada.')
    })
    return 'keep'
  },
}
