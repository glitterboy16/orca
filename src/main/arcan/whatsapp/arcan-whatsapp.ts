// WhatsApp capture: reads the linked contacts' chats from WhatsApp Web and keeps them on this
// computer. Read-only: Arcan never sends, marks as read, or stores a password.
import type {
  WhatsappAjustes,
  WhatsappChat,
  WhatsappContacto,
  WhatsappEstado,
  WhatsappSincronizado
} from '../../../shared/arcan/arcan-whatsapp-tipos'
import { aplicarArranque, arranqueDisponible } from '../arcan-arranque'
import { arcanServicio, emitirEvento } from '../arcan-servicio'
import { baseLocal } from '../datos/arcan-local'
import { claveDeJid, contactosDe } from './arcan-whatsapp-chats'
import { ConexionWhatsapp } from './arcan-whatsapp-conexion'
import type { WhatsappDb } from './arcan-whatsapp-db'
import { leerChats, traerHistoriales } from './arcan-whatsapp-historial'
import { LecturaPagina, guionLectura } from './arcan-whatsapp-pagina'
import { descargarArchivos, procesarChats } from './arcan-whatsapp-proceso'
import { esDeWhatsapp, VentanaWhatsapp } from './arcan-whatsapp-ventana'

const VIGENCIA_CONTACTOS = 30_000
// Each pass re-reads the last days, so late deliveries and edits still land without
// serialising a whole long history every few seconds.
const RELECTURA = 3 * 24 * 3_600_000

const avisarCambio = (): void => emitirEvento({ tipo: 'datos-cambiados' })

class ArcanWhatsapp {
  private readonly ventana = new VentanaWhatsapp(avisarCambio)
  private readonly conexion = new ConexionWhatsapp(avisarCambio)
  private db: Promise<WhatsappDb> | null = null
  private contactos: { lista: WhatsappContacto[]; leidos: number } = { lista: [], leidos: 0 }
  private conChat = new Set<string>()
  private ultimaCapturaTs: number | null = null
  private temporizador: NodeJS.Timeout | null = null
  private recargadaEn = 0
  private intentados = new Set<string>()
  private desdes = new Map<string, number>()
  private cola: Promise<unknown> = Promise.resolve()
  private sincronizando: WhatsappEstado['sincronizando'] = null
  repasoEnCurso = false

  baseDatos(): Promise<WhatsappDb> {
    this.db ??= (async () => {
      const db = (await baseLocal()).whatsapp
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
    const { activo, medios, notasVoz, guardarSiContiene, abrirAlEncender } =
      await arcanServicio.ajustesWhatsapp()
    const contactos = await this.contactosEnlazados().catch(() => this.contactos.lista)
    const ultimoRepaso = await db.leerMeta('ultimo_repaso')
    return {
      ...this.conexion.publico(activo),
      ventanaVisible: this.ventana.visible(),
      ultimoMensajeTs: await db.ultimoMensajeTs(),
      ultimaCapturaTs: this.ultimaCapturaTs,
      contactos: contactos.map((c) => ({
        ...c,
        chatEncontrado: this.conChat.has(claveDeJid(c.jid))
      })),
      ajustes: { medios, notasVoz, guardarSiContiene, abrirAlEncender },
      sincronizando: this.sincronizando,
      repaso: {
        ultimoTs: ultimoRepaso ? Number(ultimoRepaso) : null,
        resultado: await db.leerMeta('repaso_resultado'),
        enCurso: this.repasoEnCurso
      },
      arranqueDisponible: arranqueDisponible()
    }
  }

  alConectar(escucha: () => void): void {
    this.conexion.alConectar(escucha)
  }

  conectado(): boolean {
    return this.conexion.estado === 'conectado'
  }

  /** Angel is looking at the code: keep it fresh for a while, and replace it if it expired. */
  async renovarQr(): Promise<WhatsappEstado> {
    if ((await arcanServicio.ajustesWhatsapp()).activo) {
      this.conexion.vigilarQr()
      this.arrancar()
      if (this.conexion.sinCodigo()) {
        this.recargar()
      }
      this.programar(0)
    }
    return this.estado()
  }

  async arrancarSiActivo(): Promise<void> {
    const { activo, abrirAlEncender } = await arcanServicio.ajustesWhatsapp()
    aplicarArranque(abrirAlEncender)
    if (activo) {
      this.arrancar()
    }
  }

  async conectar(): Promise<WhatsappEstado> {
    const ajustes = await arcanServicio.ajustesWhatsapp()
    await arcanServicio.guardarAjustesWhatsapp({ ...ajustes, activo: true })
    this.conexion.vigilarQr()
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
    this.conexion.poner('apagado')
    return this.estado()
  }

  async ventanaVisible(visible: boolean): Promise<WhatsappEstado> {
    if (visible) {
      if (!(await arcanServicio.ajustesWhatsapp()).activo) {
        throw new Error('Conecta WhatsApp primero.')
      }
      this.arrancar()
      this.conexion.vigilarQr()
      this.ventana.mostrar()
      this.programar(0)
    } else {
      this.ventana.ocultar()
    }
    return this.estado()
  }

  async cambiarAjustes(ajustes: WhatsappAjustes): Promise<WhatsappEstado> {
    const actuales = await arcanServicio.ajustesWhatsapp()
    await arcanServicio.guardarAjustesWhatsapp({
      ...actuales,
      ...ajustes,
      guardarSiContiene: ajustes.guardarSiContiene.trim()
    })
    this.intentados.clear()
    aplicarArranque(ajustes.abrirAlEncender)
    return this.estado()
  }

  olvidarContactos(): void {
    this.contactos = { lista: this.contactos.lista, leidos: 0 }
  }

  async chats(): Promise<WhatsappChat[]> {
    this.conexion.exigir()
    return leerChats((codigo, ms) => this.ventana.ejecutar(codigo, ms))
  }

  /** Brings each chat's older messages from the phone, then saves them in one pass. */
  async sincronizar(
    duenoIds: readonly string[] | null,
    { soloLoNuevo = false }: { soloLoNuevo?: boolean } = {}
  ): Promise<WhatsappSincronizado> {
    this.conexion.exigir()
    if (this.sincronizando) {
      throw new Error('Ya se está sincronizando WhatsApp.')
    }
    this.olvidarContactos()
    const contactos = (await this.contactosEnlazados()).filter(
      (c) => !duenoIds || duenoIds.includes(c.duenoId)
    )
    const total = contactos.length
    this.sincronizando = { hechos: 0, total }
    avisarCambio()
    try {
      const sinChat = await traerHistoriales(
        (codigo, ms) => this.enCola(() => this.ventana.ejecutar(codigo, ms)),
        await this.baseDatos(),
        contactos,
        soloLoNuevo,
        (clave, hechos) => {
          this.desdes.delete(clave)
          this.sincronizando = { hechos, total }
          avisarCambio()
        }
      )
      return { nuevos: await this.enCola(() => this.capturar()), sinChat }
    } finally {
      this.sincronizando = null
      avisarCambio()
    }
  }

  // One script at a time against the page: a history load must not race a capture pass.
  private enCola<T>(trabajo: () => Promise<T>): Promise<T> {
    const turno = this.cola.then(trabajo, trabajo)
    this.cola = turno.catch(() => undefined)
    return turno
  }

  private arrancar(): void {
    this.conexion.arrancando()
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
    let nuevos = 0
    try {
      nuevos = await this.enCola(() => this.capturar())
    } catch (error) {
      this.conexion.poner('error', {
        error: error instanceof Error ? error.message : String(error)
      })
    }
    this.programar(this.conexion.siguienteEspera(nuevos > 0))
  }

  private recargar(): void {
    this.recargadaEn = Date.now()
    this.conexion.recargada()
    this.ventana.cargar()
  }

  /** Returns how many new messages were saved. */
  private async capturar(): Promise<number> {
    const contenido = this.ventana.contenido() ?? this.ventana.abrir()
    if (!esDeWhatsapp(contenido.getURL()) || contenido.isCrashed()) {
      if (Date.now() - this.recargadaEn > 30_000) {
        this.recargar()
      }
      this.conexion.poner('cargando')
      return 0
    }
    const contactos = await this.contactosEnlazados()
    const claves = [...new Set(contactos.map((c) => claveDeJid(c.jid)))]
    const lectura = LecturaPagina.safeParse(
      await this.ventana.ejecutar(
        guionLectura(claves, Object.fromEntries(this.desdes)),
        this.desdes.size < claves.length ? 120_000 : 20_000
      )
    )
    if (!lectura.success) {
      throw new Error('WhatsApp Web ha devuelto algo que Arcan no entiende.')
    }
    const datos = lectura.data
    if (datos.estado !== 'conectado') {
      // Back online after a gap, everything is re-read once.
      this.desdes.clear()
      if (datos.estado === 'qr') {
        const recargar = this.conexion.atenderQr(datos.qr, datos.caducado)
        if (recargar && Date.now() - this.recargadaEn > 10_000) {
          this.recargar()
        }
      } else if (datos.estado === 'cargando') {
        this.conexion.poner('cargando')
      } else {
        this.conexion.poner('error', { error: datos.error })
      }
      return 0
    }

    const { capturados, candidatos } = procesarChats(datos.chats, contactos)
    this.conChat = new Set(datos.chats.map((c) => c.clave))
    const db = await this.baseDatos()
    const ahora = Date.now()
    for (const chat of datos.chats) {
      this.desdes.set(chat.clave, ahora - RELECTURA)
    }
    const nuevos = await db.guardar(capturados, ahora)
    this.ultimaCapturaTs = ahora
    await db.ponerMeta('ultima_captura', String(ahora))
    this.conexion.poner('conectado')
    const descargados = await descargarArchivos(
      this.ventana,
      db,
      candidatos,
      await arcanServicio.ajustesWhatsapp(),
      this.intentados
    )
    if (nuevos.length > 0 || descargados > 0) {
      avisarCambio()
    }
    return nuevos.length
  }

  private async contactosEnlazados(): Promise<WhatsappContacto[]> {
    if (Date.now() - this.contactos.leidos < VIGENCIA_CONTACTOS) {
      return this.contactos.lista
    }
    const duenos = await (await arcanServicio.repositorio()).listarDuenos()
    const lista = contactosDe(duenos)
    this.contactos = { lista, leidos: Date.now() }
    return lista
  }
}

export const arcanWhatsapp = new ArcanWhatsapp()
