// Connection state as read from WhatsApp Web, and keeping the login code usable while Angel links.
import type { WhatsappConexion, WhatsappEstado } from '../../../shared/arcan/arcan-whatsapp-tipos'

// Backs off from 5 s to 20 s while nothing arrives, so a message lands well inside a minute.
const ESPERA_MINIMA = 5_000
const ESPERA_MAXIMA = 20_000
// WhatsApp renews the QR about every 20 s: a code shown late is already refused.
const ESPERA_QR = 1_500
const ESPERA_SIN_SESION = 15_000
const MINUTOS_QR_RAPIDO = 10 * 60_000
// The login page sometimes keeps a spinner where the code goes; only a reload clears it.
const QR_ATASCADO = 20_000

type Detalle = { qr?: string | null; qrCaducado?: boolean; error?: string | null }

export class ConexionWhatsapp {
  private conexion: WhatsappConexion = 'apagado'
  private qr: string | null = null
  private qrCaducado = false
  private error: string | null = null
  private qrDesde = 0
  private sinCodigoDesde = 0
  private espera = ESPERA_MINIMA
  private readonly escuchas: (() => void)[] = []

  constructor(private readonly alCambiar: () => void) {}

  get estado(): WhatsappConexion {
    return this.conexion
  }

  /** What the panel shows; everything reads as off while capture is switched off. */
  publico(activo: boolean): Pick<WhatsappEstado, 'conexion' | 'qr' | 'qrCaducado' | 'error'> {
    return {
      conexion: activo ? this.conexion : 'apagado',
      qr: activo ? this.qr : null,
      qrCaducado: activo && this.qrCaducado,
      error: activo ? this.error : null
    }
  }

  /** Runs `escucha` each time WhatsApp Web finishes loading a signed-in session. */
  alConectar(escucha: () => void): void {
    this.escuchas.push(escucha)
  }

  exigir(): void {
    if (this.conexion !== 'conectado') {
      throw new Error('WhatsApp no está conectado. Conéctalo en Ajustes y espera a que cargue.')
    }
  }

  /** Angel is linking now: renew expired codes and poll fast for a while. */
  vigilarQr(): void {
    this.qrDesde = Date.now()
  }

  sinCodigo(): boolean {
    return this.conexion === 'qr' && !this.qr
  }

  arrancando(): void {
    if (this.conexion === 'apagado') {
      this.conexion = 'cargando'
    }
  }

  recargada(): void {
    this.sinCodigoDesde = 0
  }

  poner(
    conexion: WhatsappConexion,
    { qr = null, qrCaducado = false, error = null }: Detalle = {}
  ): void {
    if (conexion !== 'qr') {
      this.sinCodigoDesde = 0
    }
    if (
      this.conexion === conexion &&
      this.qr === qr &&
      this.qrCaducado === qrCaducado &&
      this.error === error
    ) {
      return
    }
    const recienConectado = conexion === 'conectado' && this.conexion !== 'conectado'
    this.conexion = conexion
    this.qr = qr
    this.qrCaducado = qrCaducado
    this.error = error
    this.alCambiar()
    if (recienConectado) {
      for (const escucha of this.escuchas) {
        escucha()
      }
    }
  }

  /** Returns whether the page needs a reload to show a usable code. */
  atenderQr(qr: string | null, caducado: boolean): boolean {
    const ahora = Date.now()
    if (qr || caducado) {
      this.sinCodigoDesde = 0
    } else if (!this.sinCodigoDesde) {
      this.sinCodigoDesde = ahora
    }
    const atascado = this.sinCodigoDesde > 0 && ahora - this.sinCodigoDesde > QR_ATASCADO
    // An expired code is replaced only while Angel is linking, not all day in the background.
    const renovar = caducado && ahora - this.qrDesde < MINUTOS_QR_RAPIDO
    this.poner('qr', { qr: caducado ? null : qr, qrCaducado: caducado && !renovar })
    return renovar || atascado
  }

  siguienteEspera(nuevos: boolean): number {
    if (this.conexion === 'conectado') {
      this.espera = nuevos ? ESPERA_MINIMA : Math.min(Math.round(this.espera * 1.5), ESPERA_MAXIMA)
      return this.espera
    }
    if (this.conexion === 'qr' && Date.now() - this.qrDesde < MINUTOS_QR_RAPIDO) {
      return ESPERA_QR
    }
    return ESPERA_SIN_SESION
  }
}
