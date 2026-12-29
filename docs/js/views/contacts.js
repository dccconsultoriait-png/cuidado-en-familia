// Contactos con llamar y WhatsApp, y el pedido urgente con el mensaje ya escrito.
import * as api from '../api.js'
import { parsePhone } from '../rules.js'
import { ask, btn, close, esc, form, row } from '../ui.js'
const wa = (c, text) => `https://wa.me/549${c.phone}${text ? '?text=' + encodeURIComponent(text) : ''}`
const link = (href, label, cls = 'go') => `<a class="${cls}" href="${esc(href)}" ${href.startsWith('http') ? 'target="_blank" rel="noopener"' : ''}>${label}</a>`
const list = (c) => [...(c.d.contacts ?? [])].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.name.localeCompare(b.name)) // una copia vieja sin señal puede no tenerlos

export const urgentButtons = (c) => list(c).filter((x) => x.urgent && x.phone).map((x) =>
  `<div class="btns">${link(wa(x, x.urgent.replaceAll('{quien}', c.d.me.name)), `Pedirle a ${esc(x.name)} que venga`, 'go urgent')}${link('tel:+549' + x.phone, `Llamar a ${esc(x.name)}`)}</div><p class="s">Se abre WhatsApp con el mensaje escrito. Tocá la flecha de enviar. Si no contesta, llamá.</p>`).join('')

export const renderContacts = (c) => `<section id="contactos"><h2>Contactos</h2>${list(c).map((x) => row(`<b>${esc(x.name)}</b>${x.role ? `<p class="s">${esc(x.role)}</p>` : ''}${x.detail ? `<p style="white-space:pre-wrap">${esc(x.detail)}</p>` : ''}${x.phone ? `<p class="s">${x.phone.replace(/^(\d+)(\d{4})(\d{4})$/, '$1 $2-$3')}</p>` : '<p class="bad">Falta el teléfono</p>'}`,
  `<div class="btns">${x.phone ? link('tel:+549' + x.phone, 'Llamar') + link(wa(x), 'WhatsApp') : ''}${c.manage ? btn('contact', x.id, 'Editar') : ''}</div>`)).join('') || '<p>No hay contactos cargados.</p>'}${c.manage ? `<div class="btns">${btn('contact', '', 'Agregar contacto')}</div>` : ''}</section>`

export const contactActions = {
  contact(i, c) {
    const x = list(c).find((y) => y.id === i)
    form(x ? 'Editar contacto' : 'Agregar contacto', `<label>Nombre<input id="f-n" name="n" required maxlength="80" value="${esc(x?.name)}"></label><label>Quién es o para qué<input id="f-r" name="r" maxlength="120" value="${esc(x?.role)}"></label><label>Celular<input id="f-ph" name="ph" type="tel" placeholder="11 0000-0000" value="${esc(x?.phone)}"></label><label>Dirección, días y horarios<textarea id="f-de" name="de" maxlength="500">${esc(x?.detail)}</textarea></label><label>Mensaje de pedido urgente, si se lo llama en emergencias<textarea id="f-u" name="u" maxlength="500">${esc(x?.urgent)}</textarea></label><p class="s">Escribí {quien} donde va el nombre de quien pide ayuda.</p>${x ? `<div class="btns">${btn('contactdel', i, 'Quitar')}</div>` : ''}`, 'Guardar contacto', async (f) => {
      const t = (k) => f.get(k).trim(), phone = t('ph') ? parsePhone(t('ph')) : null
      if (t('ph') && !phone) throw new api.ApiError('El celular tiene que tener 10 números, sin 0 ni 15. Por ejemplo: 11 0000-0000.')
      const v = { name: t('n'), role: t('r'), phone, detail: t('de'), urgent: t('u') }
      await (x ? api.update('contacts', i, v) : api.insert('contacts', { ...v, family_id: c.d.me.family_id }))
    })
    return 'keep'
  },
  contactdel(i) { ask('¿Quitar este contacto?', 'Se borra para todos.', 'contactdel2', i, 'Sí, quitar'); return 'keep' },
  async contactdel2(i) { await api.remove('contacts', i); close() },
}
