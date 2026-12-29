import * as api from '../api.js'
import { STEPS } from '../rules.js'
import { $, ask, btn, close, esc, form, open, say } from '../ui.js'
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/heic': 'heic', 'application/pdf': 'pdf' }
const KINDS = ['Orden médica', 'Receta', 'Autorización', 'Comprobante', 'Estudio', 'DNI', 'CUD', 'Carnet de obra social', 'Factura', 'Otro']
// Con "Otro" el nombre es obligatorio: si no, después no hay cómo encontrarlo.
const naming = (kind = KINDS[0], title = '') => `<label>Qué es<select id="f-k" name="k">${KINDS.map((k) => `<option ${k === kind ? 'selected' : ''}>${k}</option>`).join('')}</select></label><label>Nombre para encontrarlo después<input id="f-ti" name="ti" maxlength="120" placeholder="DNI frente y dorso" value="${esc(title)}" ${kind === 'Otro' ? 'required' : ''}></label>`
document.addEventListener('change', (e) => { if (e.target.id === 'f-k') $('f-ti').required = e.target.value === 'Otro' })

export async function upload(files, { personId, kind, title = '', procedureId, completeStep }, c) {
  if (!files.length) throw new Error('Elegí un archivo')
  for (const f of files) {
    if (!EXT[f.type]) throw new Error(`"${f.name}" no se puede subir. Tiene que ser una foto o un PDF.`)
    if (f.size > 15728640) throw new Error(`"${f.name}" pesa más de 15 MB.`)
  }
  const family_id = c.d.me.family_id
  for (const f of files) {
    const path = `${family_id}/${personId}/${crypto.randomUUID()}.${EXT[f.type]}`
    await api.uploadFile(path, f)
    await api.insert('documents', { family_id, person_id: personId, procedure_id: procedureId || null, kind, title, filename: f.name, path, uploaded_by: c.d.me.id })
  }
  if (completeStep) await api.completeStep(procedureId, c.today, completeStep.expected)
}

export function uploadForm(c, procedure, shared) {
  const ps = c.seeProcedures ? c.d.procedures : []
  const pre = ps.find((p) => p.id === procedure)
  form('Subir orden, foto o archivo', `<label>Elegí la foto o el archivo<input id="f-f" name="f" type="file" accept="image/*,.pdf" multiple required></label>${shared ? `<p>Recibido: <b>${shared.map((f) => esc(f.name)).join(', ')}</b></p>` : ''}${c.who(pre?.person_id)}${naming()}
  ${ps.length ? `<label>Trámite relacionado<select id="f-t" name="t"><option value="">Ninguno</option>${ps.map((p) => `<option value="${p.id}" ${pre === p ? 'selected' : ''}>${esc(p.name)}, ${esc(c.person(p.person_id))}</option>`).join('')}</select></label>` : ''}${c.manage && ps.length ? '<label class="c"><input id="f-s" name="s" type="checkbox">Con esto, marcar hecho el paso actual del trámite</label>' : ''}`, 'Guardar', async (f) => {
    const p = ps.find((x) => x.id === f.get('t'))
    const step = f.get('s') && p?.due && p.done.length < STEPS.length
    await upload(f.getAll('f').filter((x) => x.size), { personId: p?.person_id ?? f.get('p'), kind: f.get('k'), title: f.get('ti').trim(), procedureId: p?.id, completeStep: step ? { expected: p.done.length } : null }, c)
    say(c.seeProcedures ? 'Guardado. Lo encontrás en Gestiones, Papeles guardados.' : 'Guardado. Ya lo ve quien lleva los trámites.')
  })
  if (shared) { const t = new DataTransfer(); shared.forEach((f) => t.items.add(f)); $('f-f').files = t.files }
}

export async function takeShared() {
  if (location.hash !== '#compartido' || !('caches' in window)) return null
  history.replaceState(null, '', location.pathname)
  const cache = await caches.open('compartido')
  const keys = await cache.keys()
  const files = await Promise.all(keys.map(async (k) => { const r = await cache.match(k); return new File([await r.blob()], decodeURIComponent(r.headers.get('x-nombre')), { type: r.headers.get('content-type') }) }))
  await caches.delete('compartido')
  return files.length ? files : null
}

export const uploadActions = {
  up(i, c) { uploadForm(c, i); return 'keep' },
  async see(i, c) {
    const x = c.d.documents.find((d) => d.id === i)
    const url = esc(await api.fileUrl(x.path))
    open(esc(x.title || x.kind), `${/\.(jpg|png|webp)$/.test(x.path) ? `<img src="${url}" alt="${esc(x.filename)}">` : `<p>${esc(x.filename)}</p>`}<div class="btns"><a class="go" href="${url}" target="_blank" rel="noopener">Abrir en grande</a></div><p class="s">El enlace dura 1 minuto.</p>`)
    return 'keep'
  },
  docname(i, c) {
    const x = c.d.documents.find((d) => d.id === i)
    form('Nombre del papel', naming(x.kind, x.title), 'Guardar', (f) => api.update('documents', i, { kind: f.get('k'), title: f.get('ti').trim() }))
    return 'keep'
  },
  docdel(i) { ask('¿Quitar este papel?', 'Se borra para todos y no se puede recuperar.', 'docdel2', i, 'Sí, quitar'); return 'keep' },
  async docdel2(i, c) { const x = c.d.documents.find((d) => d.id === i); await api.remove('documents', i); await api.removeFile(x.path); close() },
}
