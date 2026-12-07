import { useState } from 'react'
import { LoaderCircle, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import type { Empresa } from '../../../../../shared/arcan/arcan-tipos'
import { llamar, mensajeDeError } from '../arcan-cliente'
import { Boton } from '../arcan-ui'
import { useEstadoWhatsapp } from './arcan-whatsapp-cliente'
import { contactosConWhatsapp } from './ArcanMensajes'

async function sincronizar(duenoIds: string[] | null): Promise<number> {
  const { nuevos, sinChat } = await llamar('whatsapp.sincronizar', { duenoIds })
  if (sinChat.length > 0) {
    toast.warning(
      `No encuentro en WhatsApp el chat de ${sinChat.join(', ')}. Revisa el chat elegido en Editar.`
    )
  }
  return nuevos
}

/** Brings the older history of every linked chat. */
export function ArcanSincronizarWhatsapp(): React.JSX.Element | null {
  const { estado } = useEstadoWhatsapp()
  if (!estado || estado.conexion !== 'conectado') {
    return null
  }
  const progreso = estado.sincronizando
  return (
    <Boton
      disabled={Boolean(progreso)}
      onClick={() =>
        void sincronizar(null).then(
          (nuevos) =>
            toast.success(
              nuevos > 0
                ? `WhatsApp sincronizado: ${nuevos} mensajes guardados.`
                : 'WhatsApp está al día.'
            ),
          (e: unknown) => toast.error(mensajeDeError(e))
        )
      }
    >
      {progreso ? (
        <LoaderCircle className="size-4 animate-spin" aria-hidden />
      ) : (
        <RefreshCw className="size-4" aria-hidden />
      )}
      {progreso ? `Sincronizando ${progreso.hechos} de ${progreso.total}` : 'Sincronizar WhatsApp'}
    </Boton>
  )
}

/** The company's chats from WhatsApp, then Claude's summary and library over them. */
export function ArcanActualizarEmpresa({
  empresa
}: {
  empresa: Empresa
}): React.JSX.Element | null {
  const { estado } = useEstadoWhatsapp()
  const [paso, setPaso] = useState<string | null>(null)
  const duenoIds = contactosConWhatsapp(empresa).map((c) => c.duenoId)
  if (duenoIds.length === 0) {
    return null
  }

  const actualizar = async (): Promise<void> => {
    try {
      if (estado?.conexion === 'conectado') {
        setPaso('Trayendo mensajes…')
        await sincronizar(duenoIds)
      }
      setPaso('Claude está leyendo el chat…')
      for (const duenoId of duenoIds) {
        await llamar('resumenes.actualizar', { duenoId })
      }
      toast.success(`${empresa.nombre} está al día.`)
    } catch (e) {
      toast.error(`No se ha terminado de actualizar: ${mensajeDeError(e)}`)
    }
    setPaso(null)
  }

  return (
    <Boton disabled={paso !== null} onClick={() => void actualizar()}>
      {paso ? (
        <LoaderCircle className="size-4 animate-spin" aria-hidden />
      ) : (
        <RefreshCw className="size-4" aria-hidden />
      )}
      {paso ?? 'Actualizar mensajes'}
    </Boton>
  )
}
