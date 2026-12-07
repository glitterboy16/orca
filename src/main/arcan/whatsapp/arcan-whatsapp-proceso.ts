import type { WhatsappAjustes, WhatsappContacto } from '../../../shared/arcan/arcan-whatsapp-tipos'
import { guardarArchivo } from './arcan-whatsapp-archivos'
import { claveDeJid } from './arcan-whatsapp-chats'
import type { MensajeCapturado, WhatsappDb } from './arcan-whatsapp-db'
import {
  DescargaPagina,
  esNotaDeVoz,
  guionDescarga,
  tipoYTexto,
  type LecturaPagina
} from './arcan-whatsapp-pagina'
import type { VentanaWhatsapp } from './arcan-whatsapp-ventana'

const MAXIMO_ARCHIVO = 64 * 1024 * 1024

type ChatsLeidos = Extract<LecturaPagina, { estado: 'conectado' }>['chats']

export type Candidato = {
  duenoId: string
  ts: number
  nombre: string | null
  mime: string | null
  voz: boolean
}

/** Turns what the page returned into rows for Arcan's contacts, plus the files worth fetching. */
export function procesarChats(
  chats: ChatsLeidos,
  contactos: readonly WhatsappContacto[]
): { capturados: MensajeCapturado[]; candidatos: Map<string, Candidato> } {
  const porClave = new Map(contactos.map((c) => [claveDeJid(c.jid), c]))
  const capturados: MensajeCapturado[] = []
  const candidatos = new Map<string, Candidato>()
  for (const chat of chats) {
    const contacto = porClave.get(chat.clave)
    if (!contacto) {
      continue
    }
    for (const m of chat.mensajes) {
      const contenido = tipoYTexto(m)
      if (!contenido) {
        continue
      }
      const ts = Math.round(m.t * 1000)
      capturados.push({
        id: m.id,
        chatJid: contacto.jid,
        duenoId: contacto.duenoId,
        deMi: m.deMi,
        autor: m.deMi ? null : (m.autor ?? contacto.nombre),
        ...contenido,
        ts
      })
      if (contenido.tipo !== 'texto' && contenido.tipo !== 'otro' && !m.unaVez) {
        candidatos.set(m.id, {
          duenoId: contacto.duenoId,
          ts,
          nombre: m.nombreArchivo,
          mime: m.mime,
          voz: esNotaDeVoz(m)
        })
      }
    }
  }
  return { capturados, candidatos }
}

/** One try per message and session; a failed file stays as a message without it. */
export async function descargarArchivos(
  ventana: VentanaWhatsapp,
  db: WhatsappDb,
  candidatos: ReadonlyMap<string, Candidato>,
  ajustes: WhatsappAjustes,
  intentados: Set<string>
): Promise<number> {
  let descargados = 0
  for (const [id, c] of candidatos) {
    if (intentados.has(id) || !(c.voz ? ajustes.notasVoz : ajustes.medios)) {
      continue
    }
    intentados.add(id)
    const guardado = await db.mensaje(id)
    if (!guardado || guardado.archivoRuta) {
      continue
    }
    try {
      const descarga = DescargaPagina.safeParse(
        await ventana.ejecutar(guionDescarga(id, MAXIMO_ARCHIVO), 90_000)
      )
      if (!descarga.success || !descarga.data.ok) {
        continue
      }
      const { base64, nombre, mime } = descarga.data
      const datos = Buffer.from(base64, 'base64')
      const ruta = await guardarArchivo(
        c.duenoId,
        id,
        c.ts,
        nombre ?? c.nombre,
        mime ?? c.mime,
        datos
      )
      await db.ponerArchivo(id, ruta)
      descargados += 1
    } catch (error) {
      console.warn(
        '[arcan] WhatsApp file download failed:',
        error instanceof Error ? error.message : error
      )
    }
  }
  return descargados
}
