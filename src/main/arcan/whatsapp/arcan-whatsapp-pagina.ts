// What Arcan runs inside WhatsApp Web. Read-only by design: these scripts only read the page's
// in-memory chats and download media already sent to Angel. They never send, mark as read, or
// change a setting, and they skip anything that would ask WhatsApp's servers about a contact.
import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import type { MensajeTipo } from '../../../shared/arcan/arcan-whatsapp-tipos'

/** Page helpers shared by every script: ids, phone numbers behind LIDs and contact names. */
export const AYUDAS_PAGINA = `
  const serial = (w) => (w ? (w._serialized ?? w.$1 ?? null) : null)
  let apiContactos = null
  try {
    apiContactos = window.require('WAWebApiContact')
  } catch {}
  const telefonoDe = (wid) => {
    if (!wid) return null
    if (wid.server === 'c.us' || wid.server === 's.whatsapp.net') return String(wid.user)
    if (wid.server === 'lid' && apiContactos && typeof apiContactos.getPhoneNumber === 'function') {
      try {
        const pn = apiContactos.getPhoneNumber(wid)
        return pn ? String(pn.user) : null
      } catch {
        return null
      }
    }
    return null
  }
  const claveDe = (wid) => (wid && wid.server === 'g.us' ? serial(wid) : telefonoDe(wid))
  const nombreDe = (wid) => {
    const c = wid ? window.require('WAWebCollections').Contact.get(serial(wid)) : null
    const nombre = c ? c.name || c.pushname || c.formattedName : null
    return nombre ? String(nombre).slice(0, 200) : telefonoDe(wid)
  }
`

const LEER = `async (claves, desdes) => {
  const conLateral = Boolean(document.querySelector('#side, #pane-side'))
  if (!conLateral) {
    // After four renewals WhatsApp keeps the last code on screen but no longer accepts it.
    if (document.querySelector('[data-testid="link_device_qr_expired_refresh_button"]')) {
      return { estado: 'qr', qr: null, caducado: true }
    }
    const nodoQr = document.querySelector('div[data-ref]')
    if (nodoQr || document.querySelector('canvas[aria-label]')) {
      return { estado: 'qr', qr: nodoQr ? nodoQr.getAttribute('data-ref') : null, caducado: false }
    }
    if (document.querySelector('[data-testid="link_device_qr_help_link"]')) {
      return { estado: 'qr', qr: null, caducado: false }
    }
    return { estado: 'cargando' }
  }
  if (typeof window.require !== 'function') {
    return { estado: 'cargando' }
  }
  let colecciones
  try {
    colecciones = window.require('WAWebCollections')
  } catch (error) {
    return { estado: 'error', error: 'WhatsApp Web ha cambiado: ' + String(error).slice(0, 300) }
  }
  ${AYUDAS_PAGINA}
  const buscadas = new Set(claves)
  const chats = []
  for (const chat of colecciones.Chat.getModelsArray()) {
    const clave = claveDe(chat.id)
    if (!clave || !buscadas.has(clave)) continue
    const grupo = chat.id.server === 'g.us'
    const desde = (desdes[clave] || 0) / 1000
    const mensajes = []
    for (const m of chat.msgs.getModelsArray()) {
      const id = serial(m.id)
      const t = Number(m.t) || 0
      if (!id || !m.id || t < desde) continue
      mensajes.push({
        id,
        deMi: Boolean(m.id.fromMe),
        autor: grupo && !m.id.fromMe ? nombreDe(m.author) : null,
        t,
        tipo: String(m.type || ''),
        texto: m.type === 'chat' ? (m.body ?? null) : (m.caption ?? null),
        nombreArchivo: m.filename ?? null,
        mime: m.mimetype ?? null,
        unaVez: Boolean(m.isViewOnce)
      })
    }
    chats.push({ clave, mensajes })
  }
  return { estado: 'conectado', chats }
}`

const DESCARGAR = `async (id, maximo) => {
  const colecciones = window.require('WAWebCollections')
  const m = colecciones.Msg.get(id) || (await colecciones.Msg.getMessagesById([id]))?.messages?.[0]
  if (!m || !m.mediaData || m.isViewOnce) return { ok: false, motivo: 'sin archivo' }
  await m.downloadMedia({ downloadEvenIfExpensive: true, rmrReason: 1, isUserInitiated: true })
  const etapa = String(m.mediaData.mediaStage || '')
  if (etapa.includes('ERROR') || etapa === 'FETCHING') return { ok: false, motivo: etapa }
  let blob = null
  try {
    blob = window.require('WAWebMediaInMemoryBlobCache').InMemoryMediaBlobCache.get(m.mediaObject?.filehash)
  } catch {}
  if (!blob && m.mediaObject?.mediaBlob) blob = m.mediaObject.mediaBlob.forceToBlob()
  if (!blob) return { ok: false, motivo: 'sin datos' }
  if (blob.size > maximo) return { ok: false, motivo: 'demasiado grande' }
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binario = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binario += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000))
  }
  return { ok: true, base64: btoa(binario), mime: m.mimetype || blob.type || null, nombre: m.filename || null }
}`

/** `desdes` holds, per chat, the oldest message time worth re-reading; absent means everything. */
export function guionLectura(
  claves: readonly string[],
  desdes: Readonly<Record<string, number>>
): string {
  return `(${LEER})(${JSON.stringify(claves)}, ${JSON.stringify(desdes)})`
}

export function guionDescarga(id: string, maximo: number): string {
  return `(${DESCARGAR})(${JSON.stringify(id)}, ${maximo})`
}

const MensajePagina = lazyZodSchema(() =>
  z.object({
    id: z.string().min(1).max(300),
    deMi: z.boolean(),
    autor: z.string().max(200).nullable().catch(null),
    t: z.number(),
    tipo: z.string().max(60),
    texto: z
      .string()
      .nullable()
      .catch(null)
      .transform((t) => (t ? t.slice(0, 20_000) : null)),
    nombreArchivo: z.string().max(500).nullable().catch(null),
    mime: z.string().max(200).nullable().catch(null),
    unaVez: z.boolean().catch(false)
  })
)

export const LecturaPagina = lazyZodSchema(() =>
  z.discriminatedUnion('estado', [
    z.object({ estado: z.literal('cargando') }),
    z.object({
      estado: z.literal('qr'),
      qr: z.string().max(4000).nullable(),
      caducado: z.boolean().catch(false)
    }),
    z.object({ estado: z.literal('error'), error: z.string().max(1000) }),
    z.object({
      estado: z.literal('conectado'),
      chats: z
        .array(
          z.object({ clave: z.string().max(100), mensajes: z.array(MensajePagina).max(20_000) })
        )
        .max(500)
    })
  ])
)
export type LecturaPagina = z.infer<typeof LecturaPagina>
export type MensajePagina = z.infer<typeof MensajePagina>

export const DescargaPagina = lazyZodSchema(() =>
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(false), motivo: z.string().max(200) }),
    z.object({
      ok: z.literal(true),
      base64: z.string(),
      mime: z.string().max(200).nullable(),
      nombre: z.string().max(500).nullable()
    })
  ])
)

const TIPOS: Record<string, MensajeTipo> = {
  chat: 'texto',
  image: 'imagen',
  sticker: 'imagen',
  video: 'archivo',
  document: 'archivo',
  audio: 'audio',
  ptt: 'audio',
  location: 'otro',
  vcard: 'otro',
  multi_vcard: 'otro',
  poll_creation: 'otro'
}

const DESCRIPCIONES: Record<string, string> = {
  location: 'Ubicación compartida',
  vcard: 'Contacto compartido',
  multi_vcard: 'Contactos compartidos',
  poll_creation: 'Encuesta'
}

/** Content types only; system notices, deleted and still-encrypted messages return null. */
export function tipoYTexto(m: MensajePagina): { tipo: MensajeTipo; texto: string | null } | null {
  const tipo = TIPOS[m.tipo]
  if (!tipo) {
    return null
  }
  if (m.unaVez) {
    return { tipo, texto: 'Foto o vídeo de ver una vez: WhatsApp no deja guardarlo.' }
  }
  return { tipo, texto: DESCRIPCIONES[m.tipo] ?? m.texto }
}

/** Voice notes are a separate switch from photos and files. */
export function esNotaDeVoz(m: MensajePagina): boolean {
  return m.tipo === 'ptt' || m.tipo === 'audio'
}
