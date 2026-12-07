import { FileText, Mic } from 'lucide-react'
import type { Empresa } from '../../../../../shared/arcan/arcan-tipos'
import { llamar, useDatosArcan } from '../arcan-cliente'
import { TextoVacio, Vidrio } from '../arcan-ui'
import { fechaCorta } from './arcan-whatsapp-cliente'
import { abrirArchivo, contactosConWhatsapp, ImagenMensaje } from './ArcanMensajes'

const ENLACE =
  'text-xs text-arcan-acento underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'

export function ArcanArchivos({
  empresa,
  titulo = 'Archivos'
}: {
  empresa: Empresa
  titulo?: string
}): React.JSX.Element {
  const duenoIds = contactosConWhatsapp(empresa).map((c) => c.duenoId)
  const { datos, error } = useDatosArcan(
    duenoIds.length > 0 ? `archivos:${duenoIds.join(',')}` : null,
    () => llamar('whatsapp.archivos', { duenoIds })
  )
  const fotos = (datos ?? []).filter((m) => m.tipo === 'imagen' && m.archivo)
  const otros = (datos ?? []).filter((m) => !(m.tipo === 'imagen' && m.archivo))

  return (
    <Vidrio titulo={titulo}>
      {duenoIds.length === 0 ? (
        <TextoVacio>
          Esta empresa no tiene ningún contacto con WhatsApp. Añádelo en Editar para guardar lo que
          te mande.
        </TextoVacio>
      ) : null}
      {error ? <TextoVacio>No he podido leer los archivos: {error}</TextoVacio> : null}
      {datos && datos.length === 0 ? (
        <TextoVacio>Aún no te ha mandado fotos ni documentos por WhatsApp.</TextoVacio>
      ) : null}
      {fotos.length > 0 ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
          {fotos.map((m) => (
            <figure key={m.id} className="flex flex-col gap-1.5">
              <ImagenMensaje id={m.id} />
              <figcaption className="flex items-center justify-between gap-2 text-xs text-arcan-texto-3">
                {fechaCorta(m.ts)}
                <button type="button" className={ENLACE} onClick={() => abrirArchivo(m.id, true)}>
                  En la carpeta
                </button>
              </figcaption>
            </figure>
          ))}
        </div>
      ) : null}
      {otros.length > 0 ? (
        <ul className="flex flex-col divide-y divide-arcan-borde">
          {otros.map((m) => {
            const Icono = m.tipo === 'audio' ? Mic : FileText
            return (
              <li key={m.id} className="flex items-center gap-3 py-2.5 text-sm">
                <Icono className="size-4 shrink-0 text-arcan-texto-2" />
                <span className="min-w-0 flex-1 truncate">
                  {m.archivo ?? m.texto ?? (m.tipo === 'audio' ? 'Nota de voz' : 'Archivo')}
                </span>
                <span className="text-xs text-arcan-texto-3">{fechaCorta(m.ts)}</span>
                {m.archivo ? (
                  <>
                    <button
                      type="button"
                      className={ENLACE}
                      onClick={() => abrirArchivo(m.id, false)}
                    >
                      Abrir
                    </button>
                    <button
                      type="button"
                      className={ENLACE}
                      onClick={() => abrirArchivo(m.id, true)}
                    >
                      En la carpeta
                    </button>
                  </>
                ) : (
                  <span className="text-xs text-arcan-texto-3">sin guardar</span>
                )}
              </li>
            )
          })}
        </ul>
      ) : null}
    </Vidrio>
  )
}
