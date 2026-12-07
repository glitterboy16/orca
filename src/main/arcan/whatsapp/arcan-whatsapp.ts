// WhatsApp capture: reads the linked contacts' chats from WhatsApp Web and keeps them on this
// computer. Read-only: Arcan never sends, marks as read, or stores a password.
import { join } from 'node:path'
import type {
  WhatsappAjustes,
  WhatsappConexion,
  WhatsappContacto,
  WhatsappEstado
} from '../../../shared/arcan/arcan-whatsapp-tipos'
import { arcanServicio, carpetaArcan, emitirEvento } from '../arcan-servicio'
import { SqliteLocal } from '../datos/arcan-db-worker-client'
import { WhatsappDb } from './arcan-whatsapp-db'
import { LecturaPagina, guionLectura } from './arcan-whatsapp-pagina'
import { descargarArchivos, procesarChats } from './arcan-whatsapp-proceso'
import { esDeWhatsapp, VentanaWhatsapp } from './arcan-whatsapp-ventana'

// Backs off from 5 s to 20 s while nothing arrives, so a message lands well inside a minute.
const ESPERA_MINIMA = 5_000
const ESPERA_MAXIMA = 20_000
// WhatsApp renews the QR about every 20 s: keep it fresh while Angel links, then slow down.
const ESPERA_QR = 3_000
const ESPERA_SIN_SESION = 15_000
const MINUTOS_QR_RAPIDO = 10 * 60_000
const VIGENCIA_CONTACTOS = 30_000

function mensajeDe(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

class ArcanWhatsapp {
  private readonly ventana = new VentanaWhatsapp(() => emitirEvento({ tipo: 'datos-cambiados' }))
  private db: Promise<WhatsappDb> | null = null
  private conexion: WhatsappConexion = 'apagado'
  private qr: string | null = null
  private error: string | null = null
  private contactos: { lista: WhatsappContacto[]; leidos: number } = { lista: [], leidos: 0 }
  private conChat = new Set<string>()
  private ultimaCapturaTs: number | null = null
  private temporizador: NodeJS.Timeout | null = null
  private espera = ESPERA_MINIMA
  private recargadaEn = 0
  private qrDesde = 0
  private intentados = new Set<string>()

  baseDatos(): Promise<WhatsappDb> {
    this.db ??= (async () => {
      const db = new WhatsappDb(new SqliteLocal(join(carpetaArcan(), 'whatsapp.db')))
      await db.preparar()
      const ultima = await db.leerMeta('ultima_captura')
      this.ultimaCapturaTs = ultima ? Number(ultima) : null
      return db
    })().catch((error: unknown) => {
      this.db = null
      throw error
    })
    return this.db
  }

  async estado(): Promise<WhatsappEstado> {
    const db = await this.baseDatos()
    const { activo, medios, notasVoz } = await arcanServicio.ajustesWhatsapp()
    const contactos = await this.contactosEnlazados().catch(() => this.contactos.lista)
    return {
      conexion: activo ? this.conexion : 'apagado',
      qr: activo ? this.qr : null,
      error: activo ? this.error : null,
      ventanaVisible: this.ventana.visible(),
      ultimoMensajeTs: await db.ultimoMensajeTs(),
      ultimaCapturaTs: this.ultimaCapturaTs,
      contactos: contactos.map((c) => ({ ...c, chatEncontrado: this.conChat.has(c.telefono) })),
      ajustes: { medios, notasVoz }
    }
  }

  async arrancarSiActivo(): Promise<void> {
    if ((await arcanServicio.ajustesWhatsapp()).activo) {
      this.arrancar()
    }
  }

  async conectar(): Promise<WhatsappEstado> {
    const ajustes = await arcanServicio.ajustesWhatsapp()
    await arcanServicio.guardarAjustesWhatsapp({ ...ajustes, activo: true })
    this.arrancar()
    return this.estado()
  }

  /** Stops capturing and signs this computer out. Saved messages stay. */
  async desconectar(): Promise<WhatsappEstado> {
    const ajustes = await arcanServicio.ajustesWhatsapp()
    await arcanServicio.guardarAjustesWhatsapp({ ...ajustes, activo: false })
    this.parar()
    this.ventana.cerrar()
    await this.ventana.borrarSesion()
    this.ponerConexion('apagado')
    return this.estado()
  }

  async ventanaVisible(visible: boolean): Promise<WhatsappEstado> {
    if (visible) {
      if (!(await arcanServicio.ajustesWhatsapp()).activo) {
        throw new Error('Conecta WhatsApp primero.')
      }
      this.arrancar()
      this.qrDesde = Date.now()
      this.ventana.mostrar()
    } else {
      this.ventana.ocultar()
    }
    return this.estado()
  }

  async cambiarAjustes(ajustes: WhatsappAjustes): Promise<WhatsappEstado> {
    const actuales = await arcanServicio.ajustesWhatsapp()
    await arcanServicio.guardarAjustesWhatsapp({ ...actuales, ...ajustes })
    this.intentados.clear()
    return this.estado()
  }

  olvidarContactos(): void {
    this.contactos = { lista: this.contactos.lista, leidos: 0 }
  }

  private arrancar(): void {
    if (this.conexion === 'apagado') {
      this.conexion = 'cargando'
    }
    this.ventana.abrir()
    if (!this.temporizador) {
      this.programar(2_000)
    }
  }

  private parar(): void {
    if (this.temporizador) {
      clearTimeout(this.temporizador)
      this.temporizador = null
    }
  }

  private programar(ms: number): void {
    this.parar()
    this.temporizador = setTimeout(() => void this.pasada(), ms)
  }

  private async pasada(): Promise<void> {
    this.temporizador = null
    if (!(await arcanServicio.ajustesWhatsapp()).activo) {
      return
    }
    let nuevos = false
    try {
      nuevos = await this.capturar()
    } catch (error) {
      this.ponerConexion('error', { error: mensajeDe(error) })
    }
    this.programar(this.siguienteEspera(nuevos))
  }

  private siguienteEspera(nuevos: boolean): number {
    if (this.conexion === 'conectado') {
      this.espera = nuevos ? ESPERA_MINIMA : Math.min(Math.round(this.espera * 1.5), ESPERA_MAXIMA)
      return this.espera
    }
    if (this.conexion === 'qr' && Date.now() - this.qrDesde < MINUTOS_QR_RAPIDO) {
      return ESPERA_QR
    }
    return ESPERA_SIN_SESION
  }

  private async capturar(): Promise<boolean> {
    const contenido = this.ventana.contenido() ?? this.ventana.abrir()
    if (!esDeWhatsapp(contenido.getURL()) || contenido.isCrashed()) {
      if (Date.now() - this.recargadaEn > 30_000) {
        this.recargadaEn = Date.now()
        this.ventana.cargar()
      }
      this.ponerConexion('cargando')
      return false
    }
    const contactos = await this.contactosEnlazados()
    const lectura = LecturaPagina.safeParse(
      await this.ventana.ejecutar(guionLectura(contactos.map((c) => c.telefono)), 20_000)
    )
    if (!lectura.success) {
      throw new Error('WhatsApp Web ha devuelto algo que Arcan no entiende.')
    }
    const datos = lectura.data
    if (datos.estado === 'cargando') {
      this.ponerConexion('cargando')
      return false
    }
    if (datos.estado === 'qr') {
      this.ponerConexion('qr', { qr: datos.qr })
      return false
    }
    if (datos.estado === 'error') {
      this.ponerConexion('error', { error: datos.error })
      return false
    }

    const { capturados, candidatos } = procesarChats(datos.chats, contactos)
    this.conChat = new Set(datos.chats.map((c) => c.telefono))
    const db = await this.baseDatos()
    const ahora = Date.now()
    const nuevos = await db.guardar(capturados, ahora)
    this.ultimaCapturaTs = ahora
    await db.ponerMeta('ultima_captura', String(ahora))
    this.ponerConexion('conectado')
    const descargados = await descargarArchivos(
      this.ventana,
      db,
      candidatos,
      await arcanServicio.ajustesWhatsapp(),
      this.intentados
    )
    if (nuevos.length > 0 || descargados > 0) {
      emitirEvento({ tipo: 'datos-cambiados' })
    }
    return nuevos.length > 0
  }

  private async contactosEnlazados(): Promise<WhatsappContacto[]> {
    if (Date.now() - this.contactos.leidos < VIGENCIA_CONTACTOS) {
      return this.contactos.lista
    }
    const duenos = await (await arcanServicio.repositorio()).listarDuenos()
    const lista = duenos.flatMap((d) => {
      const telefono = d.whatsappJid?.split('@')[0]?.replace(/\D/g, '') ?? ''
      return telefono ? [{ duenoId: d.id, nombre: d.nombre, telefono, chatEncontrado: false }] : []
    })
    this.contactos = { lista, leidos: Date.now() }
    return lista
  }

  private ponerConexion(
    conexion: WhatsappConexion,
    { qr = null, error = null }: { qr?: string | null; error?: string | null } = {}
  ): void {
    if (this.conexion === conexion && this.qr === qr && this.error === error) {
      return
    }
    if (conexion === 'qr' && this.conexion !== 'qr') {
      this.qrDesde = Date.now()
    }
    this.conexion = conexion
    this.qr = qr
    this.error = error
    emitirEvento({ tipo: 'datos-cambiados' })
  }
}

export const arcanWhatsapp = new ArcanWhatsapp()
