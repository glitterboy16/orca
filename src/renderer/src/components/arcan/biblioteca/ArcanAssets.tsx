import { useEffect, useState } from 'react'
import { FileText } from 'lucide-react'
import { toast } from 'sonner'
import type { ElementoBiblioteca } from '../../../../../shared/arcan/arcan-biblioteca-tipos'
import type { Empresa } from '../../../../../shared/arcan/arcan-tipos'
import { llamar, mensajeDeError } from '../arcan-cliente'
import { Boton, TextoVacio, Vidrio } from '../arcan-ui'
import { ArcanArchivos } from '../whatsapp/ArcanArchivos'
import { fechaCorta } from '../whatsapp/arcan-whatsapp-cliente'

const ES_IMAGEN = /\.(jpe?g|png|webp|gif)$/i
const ENLACE =
  'text-xs text-arcan-acento underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'

function useImagen(id: string, empresaId: string): string | null | undefined {
  const [imagen, setImagen] = useState<{ id: string; url: string | null } | null>(null)
  useEffect(() => {
    let vigente = true
    llamar('biblioteca.imagen', { id, empresaId }).then(
      (url) => vigente && setImagen({ id, url }),
      () => vigente && setImagen({ id, url: null })
    )
    return () => {
      vigente = false
    }
  }, [id, empresaId])
  return imagen?.id === id ? imagen.url : undefined
}

function abrir(id: string, empresaId: string, enCarpeta: boolean): void {
  llamar('biblioteca.abrir', { id, empresaId, enCarpeta }).catch((e: unknown) =>
    toast.error(mensajeDeError(e))
  )
}

function Miniatura({
  asset,
  empresaId
}: {
  asset: ElementoBiblioteca
  empresaId: string
}): React.JSX.Element {
  const url = useImagen(asset.id, empresaId)
  return (
    <button
      type="button"
      onClick={() => abrir(asset.id, empresaId, false)}
      aria-label={`Abrir ${asset.titulo}`}
      className="aspect-square w-full overflow-hidden rounded-[10px] bg-arcan-vidrio focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {url ? <img src={url} alt={asset.titulo} className="size-full object-cover" /> : null}
    </button>
  )
}

export function ArcanAssets({
  empresa,
  assets
}: {
  empresa: Empresa
  assets: ElementoBiblioteca[]
}): React.JSX.Element {
  const [anadiendo, setAnadiendo] = useState(false)
  const imagenes = assets.filter((a) => a.archivo && ES_IMAGEN.test(a.archivo))
  const otros = assets.filter((a) => !(a.archivo && ES_IMAGEN.test(a.archivo)))

  const anadir = async (): Promise<void> => {
    setAnadiendo(true)
    try {
      const n = await llamar('biblioteca.anadirArchivos', { empresaId: empresa.id })
      if (n > 0) {
        toast.success(n === 1 ? 'Archivo añadido.' : `${n} archivos añadidos.`)
      }
    } catch (e) {
      toast.error(mensajeDeError(e))
    }
    setAnadiendo(false)
  }

  return (
    <div className="flex flex-col gap-5">
      <Vidrio
        titulo="Tus archivos"
        acciones={
          <Boton disabled={anadiendo} onClick={() => void anadir()}>
            + Añadir archivos
          </Boton>
        }
      >
        {assets.length === 0 ? (
          <TextoVacio>Logos, fotos, cartas, contratos… Se copian a la carpeta de Arcan.</TextoVacio>
        ) : null}
        {imagenes.length > 0 ? (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 xl:grid-cols-6">
            {imagenes.map((a) => (
              <figure key={a.id} className="flex flex-col gap-1">
                <Miniatura asset={a} empresaId={empresa.id} />
                <figcaption className="truncate text-xs text-arcan-texto-3">{a.titulo}</figcaption>
              </figure>
            ))}
          </div>
        ) : null}
        {otros.length > 0 ? (
          <ul className="flex flex-col divide-y divide-arcan-borde">
            {otros.map((a) => (
              <li key={a.id} className="flex items-center gap-3 py-2.5 text-sm">
                <FileText className="size-4 shrink-0 text-arcan-texto-2" />
                <span className="min-w-0 flex-1 truncate">{a.titulo}</span>
                <span className="text-xs text-arcan-texto-3">{fechaCorta(a.actualizado)}</span>
                <button
                  type="button"
                  className={ENLACE}
                  onClick={() => abrir(a.id, empresa.id, false)}
                >
                  Abrir
                </button>
                <button
                  type="button"
                  className={ENLACE}
                  onClick={() => abrir(a.id, empresa.id, true)}
                >
                  En la carpeta
                </button>
                <button
                  type="button"
                  className={ENLACE}
                  onClick={() =>
                    void llamar('biblioteca.borrar', { id: a.id, empresaId: empresa.id }).catch(
                      (e: unknown) => toast.error(mensajeDeError(e))
                    )
                  }
                >
                  Quitar
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </Vidrio>
      <ArcanArchivos empresa={empresa} titulo="Del chat de WhatsApp" />
    </div>
  )
}
