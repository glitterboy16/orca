export const MENSAJE_TIPOS = ['texto', 'imagen', 'audio', 'archivo', 'otro'] as const
export type MensajeTipo = (typeof MENSAJE_TIPOS)[number]

/** A WhatsApp message kept on this computer; it stays even after WhatsApp deletes it. */
export type Mensaje = {
  id: string
  chatJid: string
  duenoId: string
  deMi: boolean
  autor: string | null
  tipo: MensajeTipo
  texto: string | null
  /** Saved file name, when the photo or file was downloaded. */
  archivo: string | null
  /** Milliseconds, as sent by WhatsApp. */
  ts: number
}

export type MensajesPagina = { mensajes: Mensaje[]; hayMas: boolean }

export type WhatsappConexion = 'apagado' | 'cargando' | 'qr' | 'conectado' | 'error'

export type WhatsappAjustes = {
  /** Photos and files. */
  medios: boolean
  notasVoz: boolean
  /** Comma-separated words: every chat or contact whose name has one is saved without linking. */
  guardarSiContiene: string
  /** Installed Arcan opens, minimised, when Windows starts, so the daily review runs. */
  abrirAlEncender: boolean
}

/** Once a day: saves the matching chats, brings what arrived while off, and refreshes summaries. */
export type WhatsappRepaso = {
  ultimoTs: number | null
  /** What the last review did, or why it stopped. */
  resultado: string | null
  enCurso: boolean
}

export type WhatsappContacto = {
  duenoId: string
  nombre: string
  /** `34600111222@s.whatsapp.net` for a person, `…@g.us` for a group. */
  jid: string
  /** Whether WhatsApp Web has this chat loaded. */
  chatEncontrado: boolean
}

/** One of Angel's chats, to link a company to it. */
export type WhatsappChat = { jid: string; nombre: string; grupo: boolean; ultimoTs: number | null }

export type WhatsappSincronizado = { nuevos: number; sinChat: string[] }

export type WhatsappEstado = {
  conexion: WhatsappConexion
  /** The QR payload WhatsApp Web shows, when it can be read from the page. */
  qr: string | null
  /** WhatsApp stopped renewing the code; Arcan asks for a fresh one. */
  qrCaducado: boolean
  error: string | null
  ventanaVisible: boolean
  ultimoMensajeTs: number | null
  /** Last time a capture pass finished, connected. */
  ultimaCapturaTs: number | null
  contactos: WhatsappContacto[]
  ajustes: WhatsappAjustes
  /** Progress while older history is being brought in, in chats. */
  sincronizando: { hechos: number; total: number } | null
  repaso: WhatsappRepaso
  /** Opening at Windows start only works in the installed app, not in `pnpm dev`. */
  arranqueDisponible: boolean
}

/** Claude's summary of one contact's chat: a part per company, plus what fits none of them. */
export type ResumenDueno = {
  duenoId: string
  porEmpresa: Record<string, string>
  general: string | null
  /** Newest message the summary has read. */
  hastaTs: number | null
  generadoTs: number | null
  /** Messages after `hastaTs`, Angel's included. */
  sinResumir: number
}

/** A company with unseen messages from any of its contacts, and the latest of them. */
export type NuevosEmpresa = { empresaId: string; nuevos: number; ultimo: Mensaje }
