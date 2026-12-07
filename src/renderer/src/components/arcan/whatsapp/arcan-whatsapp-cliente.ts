import { useEffect, useState } from 'react'
import type {
  WhatsappConexion,
  WhatsappEstado
} from '../../../../../shared/arcan/arcan-whatsapp-tipos'
import { llamar, useDatosArcan } from '../arcan-cliente'

export const NOMBRE_CONEXION: Record<WhatsappConexion, string> = {
  apagado: 'Sin conectar',
  cargando: 'Cargando',
  qr: 'Falta vincular',
  conectado: 'Conectado',
  error: 'Con problemas'
}

const HORAS_AVISO = 20

export type EstadoWhatsappLeido = WhatsappEstado & { leidoEn: number }

export function useEstadoWhatsapp(): {
  estado: EstadoWhatsappLeido | undefined
  error: string | null
} {
  const { datos, error } = useDatosArcan('whatsapp', async () => ({
    ...(await llamar('whatsapp.estado')),
    leidoEn: Date.now()
  }))
  return { estado: datos, error }
}

/** Hours since the last capture, once it passes the point where temporary messages may be lost. */
export function horasSinCaptura(estado: EstadoWhatsappLeido): number | null {
  if (estado.conexion === 'apagado' || estado.ultimaCapturaTs === null) {
    return null
  }
  const horas = (estado.leidoEn - estado.ultimaCapturaTs) / 3_600_000
  return horas >= HORAS_AVISO ? Math.floor(horas) : null
}

const FECHA = new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })
const HORA = new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit' })
const FECHA_CORTA = new Intl.DateTimeFormat('es-ES', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit'
})

export const fechaLarga = (ts: number): string => FECHA.format(ts)
export const hora = (ts: number): string => HORA.format(ts)
export const fechaCorta = (ts: number): string => FECHA_CORTA.format(ts)

export function haceTiempo(ts: number, ahora: number): string {
  const minutos = Math.max(0, Math.round((ahora - ts) / 60_000))
  if (minutos < 1) {
    return 'hace un momento'
  }
  if (minutos < 60) {
    return `hace ${minutos} min`
  }
  const horas = Math.floor(minutos / 60)
  return horas < 24 ? `hace ${horas} h` : fechaCorta(ts)
}

/** Saved photos never change, so they load once and skip Arcan's change events. */
export function useImagenWhatsapp(id: string): string | null | undefined {
  const [imagen, setImagen] = useState<{ id: string; url: string | null } | null>(null)
  useEffect(() => {
    let vigente = true
    llamar('whatsapp.imagen', { id }).then(
      (url) => vigente && setImagen({ id, url }),
      () => vigente && setImagen({ id, url: null })
    )
    return () => {
      vigente = false
    }
  }, [id])
  return imagen?.id === id ? imagen.url : undefined
}
