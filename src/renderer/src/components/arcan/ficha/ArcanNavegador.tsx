import { useRef } from 'react'
import { ArrowLeft, ArrowRight, ExternalLink, RotateCw, X } from 'lucide-react'
import { Boton, TextoVacio } from '../arcan-ui'
import { useArcanWebview } from './arcan-webview'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'

export type PaginaNavegador = { titulo: string; url: string }

const BOTON_ICONO =
  'rounded-md p-2 text-arcan-texto-2 hover:bg-arcan-vidrio hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-40'

export function ArcanNavegador({
  pagina,
  particion,
  onCerrar
}: {
  pagina: PaginaNavegador
  particion: string
  onCerrar: () => void
}): React.JSX.Element {
  const contenedor = useRef<HTMLDivElement>(null)
  const { webview, estado } = useArcanWebview(contenedor, pagina.url, particion, pagina.titulo)

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-1 border-b border-arcan-borde px-4 py-2">
        <button
          type="button"
          aria-label="Atrás"
          className={BOTON_ICONO}
          onClick={() => webview.current?.goBack()}
        >
          <ArrowLeft className="size-4" />
        </button>
        <button
          type="button"
          aria-label="Adelante"
          className={BOTON_ICONO}
          onClick={() => webview.current?.goForward()}
        >
          <ArrowRight className="size-4" />
        </button>
        <button
          type="button"
          aria-label="Recargar"
          className={BOTON_ICONO}
          onClick={() => webview.current?.reload()}
        >
          <RotateCw className={estado.cargando ? 'size-4 animate-spin' : 'size-4'} />
        </button>
        <div className="flex min-w-0 flex-1 flex-col px-2">
          <span className="truncate text-sm font-medium">{pagina.titulo}</span>
          <span className="truncate font-mono text-xs text-arcan-texto-3">{estado.url}</span>
        </div>
        <Boton
          variante="fantasma"
          onClick={() => openAppHttpLink(estado.url || pagina.url, { destination: 'system' })}
        >
          <ExternalLink className="size-4" />
          Abrir en el navegador del sistema
        </Boton>
        <button
          type="button"
          aria-label="Cerrar navegador"
          className={BOTON_ICONO}
          onClick={onCerrar}
        >
          <X className="size-4" />
        </button>
      </div>
      {estado.fallo ? (
        <div className="flex flex-col items-start gap-3 px-6 py-4">
          <TextoVacio>No carga: {estado.fallo}.</TextoVacio>
        </div>
      ) : null}
      <div
        ref={contenedor}
        className="relative flex min-h-0 flex-1 overflow-hidden bg-background"
      />
    </div>
  )
}
