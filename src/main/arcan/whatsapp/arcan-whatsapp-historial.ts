// Angel's chat list and older history, asked of the page one chat at a time.
import type { WhatsappChat, WhatsappContacto } from '../../../shared/arcan/arcan-whatsapp-tipos'
import {
  claveDeJid,
  guionChats,
  guionHistorial,
  HistorialChat,
  ListaChats,
  ordenarChats
} from './arcan-whatsapp-chats'
import type { WhatsappDb } from './arcan-whatsapp-db'

const MAXIMO_HISTORIAL = 10_000
const LIMITE_HISTORIAL = 10 * 60_000

type Ejecutar = (codigo: string, ms: number) => Promise<unknown>

export async function leerChats(ejecutar: Ejecutar): Promise<WhatsappChat[]> {
  const lista = ListaChats.safeParse(await ejecutar(guionChats(), 30_000))
  if (!lista.success || lista.data.estado !== 'conectado') {
    throw new Error('WhatsApp Web aún no ha cargado tus chats. Prueba en unos segundos.')
  }
  return ordenarChats(lista.data.chats)
}

/**
 * Brings each chat's older messages from the phone. With `soloLoNuevo`, a chat whose history was
 * already brought stops at its newest saved message. Returns the contacts with no chat.
 */
export async function traerHistoriales(
  ejecutar: Ejecutar,
  db: WhatsappDb,
  contactos: readonly WhatsappContacto[],
  soloLoNuevo: boolean,
  alTerminarChat: (clave: string, hechos: number) => void
): Promise<string[]> {
  const sinChat: string[] = []
  const ultimos = soloLoNuevo
    ? await db.ultimoPorDueno(contactos.map((c) => c.duenoId))
    : new Map<string, number>()
  for (const [i, contacto] of contactos.entries()) {
    const clave = claveDeJid(contacto.jid)
    const traido = soloLoNuevo && (await db.leerMeta(`historial:${clave}`)) !== null
    const hasta = traido ? (ultimos.get(contacto.duenoId) ?? 0) : 0
    const historial = HistorialChat.safeParse(
      await ejecutar(guionHistorial(clave, MAXIMO_HISTORIAL, hasta), LIMITE_HISTORIAL)
    )
    if (!historial.success || !historial.data.ok) {
      sinChat.push(contacto.nombre)
    } else if (!traido) {
      await db.ponerMeta(`historial:${clave}`, String(Date.now()))
    }
    alTerminarChat(clave, i + 1)
  }
  return sinChat
}
