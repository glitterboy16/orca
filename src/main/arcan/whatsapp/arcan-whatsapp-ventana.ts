import { app, BrowserWindow, session } from 'electron'
import { isHiddenHelperContents, openHiddenHelperWindow } from '../../browser/hidden-helper-window'
import { cleanElectronUserAgent } from '../../browser/identity/browser-process-user-agent'

const PARTICION = 'persist:arcan-whatsapp'
export const URL_WHATSAPP = 'https://web.whatsapp.com/'

export function esDeWhatsapp(url: string): boolean {
  try {
    const { protocol, hostname } = new URL(url)
    return (
      protocol === 'https:' && (hostname === 'whatsapp.com' || hostname.endsWith('.whatsapp.com'))
    )
  } catch {
    return false
  }
}

let sesionLista = false

function sesionWhatsapp(): Electron.Session {
  const sesion = session.fromPartition(PARTICION)
  if (!sesionLista) {
    sesionLista = true
    // A plain Chrome identity: WhatsApp Web turns unknown browsers away.
    sesion.setUserAgent(cleanElectronUserAgent(app.userAgentFallback))
    // Read-only: no notifications, microphone, camera or downloads for this page.
    sesion.setPermissionRequestHandler((_contenido, _permiso, responder) => responder(false))
    sesion.setPermissionCheckHandler(() => false)
    sesion.on('will-download', (evento) => evento.preventDefault())
  }
  return sesion
}

/** WhatsApp Web in its own hidden window, alive while Arcan runs. Shown only when Angel asks. */
export class VentanaWhatsapp {
  private ventana: BrowserWindow | null = null
  private saliendo = false
  private vigilando = false

  constructor(private readonly alCambiar: () => void) {}

  abrir(): Electron.WebContents {
    if (this.ventana && !this.ventana.isDestroyed()) {
      return this.ventana.webContents
    }
    const ventana = openHiddenHelperWindow(sesionWhatsapp())
    ventana.setTitle('WhatsApp · Arcan')
    ventana.setSize(1100, 820)
    ventana.center()
    ventana.removeMenu()
    const contenido = ventana.webContents
    // Hidden pages get their timers throttled; WhatsApp must keep receiving.
    contenido.setBackgroundThrottling(false)
    contenido.setWindowOpenHandler(() => ({ action: 'deny' }))
    contenido.on('will-navigate', (evento, url) => {
      if (!esDeWhatsapp(url)) {
        evento.preventDefault()
      }
    })
    ventana.on('page-title-updated', (evento) => evento.preventDefault())
    ventana.on('close', (evento) => {
      if (!this.saliendo) {
        evento.preventDefault()
        ventana.hide()
      }
    })
    ventana.on('show', this.alCambiar)
    ventana.on('hide', this.alCambiar)
    ventana.on('closed', () => {
      if (this.ventana === ventana) {
        this.ventana = null
      }
      this.alCambiar()
    })
    this.ventana = ventana
    this.vigilarCierre()
    this.cargar()
    return contenido
  }

  cargar(): void {
    this.ventana?.webContents.loadURL(URL_WHATSAPP).catch((error: unknown) => {
      console.warn('[arcan] WhatsApp Web did not load:', error)
    })
  }

  contenido(): Electron.WebContents | null {
    return this.ventana && !this.ventana.isDestroyed() ? this.ventana.webContents : null
  }

  visible(): boolean {
    return Boolean(this.ventana && !this.ventana.isDestroyed() && this.ventana.isVisible())
  }

  mostrar(): void {
    this.abrir()
    this.ventana?.show()
  }

  ocultar(): void {
    this.ventana?.hide()
  }

  cerrar(): void {
    const ventana = this.ventana
    this.ventana = null
    if (ventana && !ventana.isDestroyed()) {
      ventana.destroy()
    }
  }

  async borrarSesion(): Promise<void> {
    await sesionWhatsapp().clearStorageData()
  }

  /** Runs a read script in the page, giving up if WhatsApp Web hangs. */
  async ejecutar(codigo: string, ms: number): Promise<unknown> {
    const contenido = this.contenido()
    if (!contenido) {
      throw new Error('La ventana de WhatsApp no está abierta.')
    }
    let temporizador: NodeJS.Timeout | undefined
    const limite = new Promise<never>((_resolver, rechazar) => {
      temporizador = setTimeout(() => rechazar(new Error('WhatsApp Web no responde.')), ms)
    })
    try {
      return await Promise.race([contenido.executeJavaScript(codigo, false), limite])
    } finally {
      clearTimeout(temporizador)
    }
  }

  // A hidden window would keep the app alive on Windows once Angel closes Arcan.
  private vigilarCierre(): void {
    if (this.vigilando) {
      return
    }
    this.vigilando = true
    app.on('before-quit', () => {
      this.saliendo = true
    })
    const revisar = (): void => {
      setImmediate(() => this.cerrarSiSola())
    }
    app.on('browser-window-created', (_evento, ventana) => ventana.once('closed', revisar))
    for (const ventana of BrowserWindow.getAllWindows()) {
      ventana.once('closed', revisar)
    }
  }

  private cerrarSiSola(): void {
    const quedan = BrowserWindow.getAllWindows().some(
      (v) => !v.isDestroyed() && !isHiddenHelperContents(v.webContents)
    )
    if (!quedan) {
      this.cerrar()
    }
  }
}
