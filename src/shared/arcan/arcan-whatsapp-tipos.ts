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
}

export type WhatsappContacto = {
  duenoId: string
  nombre: string
  telefono: string
  /** Whether WhatsApp Web has a chat with this number loaded. */
  chatEncontrado: boolean
}

export type WhatsappEstado = {
  conexion: WhatsappConexion
  /** The QR payload WhatsApp Web shows, when it can be read from the page. */
  qr: string | null
  error: string | null
  ventanaVisible: boolean
  ultimoMensajeTs: number | null
  /** Last time a capture pass finished, connected. */
  ultimaCapturaTs: number | null
  contactos: WhatsappContacto[]
  ajustes: WhatsappAjustes
}
