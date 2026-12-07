import type { BovedaResumen, EmpresaFila } from '../../../../../shared/arcan/arcan-tipos'
import type { Mensaje, WhatsappConexion } from '../../../../../shared/arcan/arcan-whatsapp-tipos'
import { llamar, useDatosArcan } from '../arcan-cliente'
import { abrirEmpresa } from '../arcan-navegacion'
import { TextoVacio, Vidrio } from '../arcan-ui'
import { fechaCorta } from './arcan-whatsapp-cliente'

function vistaPrevia(m: Mensaje): string {
  const texto = m.texto?.replace(/\s+/g, ' ').trim() ?? ''
  if (m.tipo === 'imagen') {
    return texto ? `Foto: ${texto}` : 'Foto'
  }
  if (m.tipo === 'audio') {
    return 'Nota de voz'
  }
  if (m.tipo === 'archivo') {
    return m.archivo ?? (texto || 'Archivo')
  }
  return texto || 'Mensaje'
}

export function ArcanNuevosBoveda({
  boveda,
  empresas,
  conexion
}: {
  boveda: BovedaResumen
  empresas: EmpresaFila[]
  conexion: WhatsappConexion
}): React.JSX.Element {
  const { datos } = useDatosArcan(`nuevos:${boveda.id}`, () =>
    llamar('whatsapp.nuevosBoveda', { bovedaId: boveda.id })
  )
  const filas = (datos ?? []).flatMap((n) => {
    const empresa = empresas.find((e) => e.id === n.empresaId)
    return empresa ? [{ ...n, empresa }] : []
  })

  return (
    <Vidrio titulo="Mensajes nuevos">
      {filas.length > 0 ? (
        <ul className="flex flex-col divide-y divide-arcan-borde">
          {filas.map(({ empresa, nuevos, ultimo }) => (
            <li key={empresa.id}>
              <button
                type="button"
                onClick={() => abrirEmpresa(boveda.id, empresa.id)}
                className="group flex w-full flex-col gap-1 rounded-md py-2.5 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate group-hover:text-arcan-acento">
                    {empresa.nombre}
                    {ultimo.autor ? (
                      <span className="text-arcan-texto-3"> · {ultimo.autor}</span>
                    ) : null}
                  </span>
                  <span className="flex shrink-0 items-center gap-2 text-xs text-arcan-texto-3">
                    {fechaCorta(ultimo.ts)}
                    <span className="min-w-5 rounded-full bg-arcan-acento/15 px-1.5 text-center font-medium text-arcan-acento">
                      {nuevos}
                    </span>
                  </span>
                </span>
                <span className="truncate text-xs text-arcan-texto-2">{vistaPrevia(ultimo)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <TextoVacio>
          {conexion === 'apagado'
            ? 'Cuando conectes WhatsApp en Ajustes, aquí saldrán las empresas con mensajes que aún no has visto.'
            : 'No hay mensajes sin ver.'}
        </TextoVacio>
      )}
    </Vidrio>
  )
}
