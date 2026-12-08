// Angel's chat list and older history. Still read-only: loading earlier messages asks his own
// phone for them, the same as scrolling up in WhatsApp Web; nothing is sent or marked as read.
import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import type { Dueno } from '../../../shared/arcan/arcan-tipos'
import type { WhatsappChat, WhatsappContacto } from '../../../shared/arcan/arcan-whatsapp-tipos'
import { AYUDAS_PAGINA } from './arcan-whatsapp-pagina'

const LISTAR = `async () => {
  if (typeof window.require !== 'function' || !document.querySelector('#side, #pane-side')) {
    return { estado: 'cargando' }
  }
  let colecciones
  try {
    colecciones = window.require('WAWebCollections')
  } catch (error) {
    return { estado: 'error', error: 'WhatsApp Web ha cambiado: ' + String(error).slice(0, 300) }
  }
  ${AYUDAS_PAGINA}
  const vistas = new Set()
  const chats = []
  for (const chat of colecciones.Chat.getModelsArray()) {
    const servidor = chat.id && chat.id.server
    if (!['g.us', 'c.us', 'lid', 's.whatsapp.net'].includes(servidor)) continue
    const clave = claveDe(chat.id)
    if (!clave || vistas.has(clave)) continue
    vistas.add(clave)
    const grupo = servidor === 'g.us'
    const contacto = grupo ? null : colecciones.Contact.get(serial(chat.id))
    const nombre = chat.formattedTitle || chat.name || (contacto && (contacto.name || contacto.pushname))
    chats.push({
      jid: grupo ? clave : clave + '@s.whatsapp.net',
      nombre: String(nombre || '+' + clave).slice(0, 200),
      grupo,
      t: Number(chat.t) || 0
    })
  }
  for (const c of colecciones.Contact.getModelsArray()) {
    if (!c.isMyContact || !c.name || !c.id || c.id.server !== 'c.us') continue
    const clave = telefonoDe(c.id)
    if (!clave || vistas.has(clave)) continue
    vistas.add(clave)
    chats.push({ jid: clave + '@s.whatsapp.net', nombre: String(c.name).slice(0, 200), grupo: false, t: 0 })
  }
  return { estado: 'conectado', chats: chats.slice(0, 3000) }
}`

const HISTORIAL = `async (clave, maximo, hastaTs) => {
  const colecciones = window.require('WAWebCollections')
  ${AYUDAS_PAGINA}
  const chat = colecciones.Chat.getModelsArray().find((c) => claveDe(c.id) === clave)
  if (!chat) return { ok: false, motivo: 'sin chat' }
  let cargador = null
  try {
    cargador = window.require('WAWebChatLoadMessages')
  } catch {}
  if (!cargador || typeof cargador.loadEarlierMsgs !== 'function') {
    return { ok: false, motivo: 'WhatsApp Web ha cambiado' }
  }
  const cargar = async () => {
    try {
      return await cargador.loadEarlierMsgs({ chat })
    } catch {
      return await cargador.loadEarlierMsgs(chat)
    }
  }
  const sinMas = () => Boolean(chat.msgs.msgLoadState && chat.msgs.msgLoadState.noEarlierMsgs)
  const alcanzado = () =>
    hastaTs > 0 && chat.msgs.getModelsArray().some((m) => (Number(m.t) || 0) * 1000 <= hastaTs)
  let vueltas = 0
  while (chat.msgs.getModelsArray().length < maximo && vueltas < 500 && !sinMas() && !alcanzado()) {
    const nuevos = await cargar()
    vueltas += 1
    if (!nuevos || !nuevos.length) break
  }
  return { ok: true, total: chat.msgs.getModelsArray().length, completo: sinMas() }
}`

export function guionChats(): string {
  return `(${LISTAR})()`
}

/** Loads earlier messages until `maximo`, or until it reaches `hastaTs` (0 means no stop). */
export function guionHistorial(clave: string, maximo: number, hastaTs = 0): string {
  return `(${HISTORIAL})(${JSON.stringify(clave)}, ${maximo}, ${hastaTs})`
}

export const ListaChats = lazyZodSchema(() =>
  z.discriminatedUnion('estado', [
    z.object({ estado: z.literal('cargando') }),
    z.object({ estado: z.literal('error'), error: z.string().max(1000) }),
    z.object({
      estado: z.literal('conectado'),
      chats: z
        .array(
          z.object({
            jid: z.string().min(3).max(120),
            nombre: z.string().max(200),
            grupo: z.boolean(),
            t: z.number()
          })
        )
        .max(3000)
    })
  ])
)

export const HistorialChat = lazyZodSchema(() =>
  z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(false), motivo: z.string().max(200) }),
    z.object({ ok: z.literal(true), total: z.number(), completo: z.boolean() })
  ])
)

/** Chats are matched by phone number, or by the group id for groups. */
export function claveDeJid(jid: string): string {
  return jid.endsWith('@g.us') ? jid : (jid.split('@')[0] ?? '').replace(/\D/g, '')
}

export function ordenarChats(
  chats: Extract<z.infer<typeof ListaChats>, { estado: 'conectado' }>['chats']
): WhatsappChat[] {
  return chats
    .map((c) => ({
      jid: c.jid,
      nombre: c.nombre,
      grupo: c.grupo,
      ultimoTs: c.t ? c.t * 1000 : null
    }))
    .toSorted((a, b) => (b.ultimoTs ?? 0) - (a.ultimoTs ?? 0))
}

export function contactosDe(duenos: readonly Dueno[]): WhatsappContacto[] {
  return duenos.flatMap((d) =>
    d.whatsappJid && claveDeJid(d.whatsappJid)
      ? [{ duenoId: d.id, nombre: d.nombre, jid: d.whatsappJid, chatEncontrado: false }]
      : []
  )
}

const sinAcentos = (texto: string): string =>
  texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Comma-separated words; accents and case don't count. */
export function palabrasDe(filtro: string): string[] {
  return filtro
    .split(',')
    .map((p) => sinAcentos(p.trim()))
    .filter(Boolean)
}

/** Chats and contacts whose name contains any of the words. */
export function chatsQueCoinciden(
  chats: readonly WhatsappChat[],
  palabras: readonly string[]
): WhatsappChat[] {
  return chats.filter((c) => {
    const nombre = sinAcentos(c.nombre)
    return palabras.some((p) => nombre.includes(p))
  })
}
