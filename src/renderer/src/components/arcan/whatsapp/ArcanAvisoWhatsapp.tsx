import { useArcanNavegacion } from '../arcan-navegacion'
import { horasSinCaptura, useEstadoWhatsapp } from './arcan-whatsapp-cliente'

/** Shown across Arcan when capture has been off long enough to lose temporary messages. */
export function ArcanAvisoWhatsapp(): React.JSX.Element | null {
  const pantalla = useArcanNavegacion((s) => s.pantalla)
  const ir = useArcanNavegacion((s) => s.ir)
  const { estado } = useEstadoWhatsapp()
  const horas = estado ? horasSinCaptura(estado) : null
  if (horas === null || pantalla.tipo === 'ajustes' || pantalla.tipo === 'arranque') {
    return null
  }
  return (
    <div
      role="alert"
      className="flex shrink-0 items-center justify-between gap-4 border-b border-arcan-acento/40 px-6 py-2.5 text-sm"
    >
      <span>
        WhatsApp lleva {horas} horas sin guardar mensajes: los temporales de ese tiempo pueden
        haberse perdido.
      </span>
      <button
        type="button"
        onClick={() => ir({ tipo: 'ajustes', volverA: pantalla })}
        className="shrink-0 text-arcan-acento underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      >
        Revisar
      </button>
    </div>
  )
}
