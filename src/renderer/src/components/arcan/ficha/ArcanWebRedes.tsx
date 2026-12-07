import { useRef } from 'react'
import type { ArcanRed, Empresa } from '../../../../../shared/arcan/arcan-tipos'
import { llamar, useDatosArcan } from '../arcan-cliente'
import { Boton, TextoVacio, Vidrio } from '../arcan-ui'
import { useArcanWebview } from './arcan-webview'
import type { PaginaNavegador } from './ArcanNavegador'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'

const REDES: {
  red: ArcanRed
  nombre: string
  campo: 'tiktokUrl' | 'facebookUrl' | 'instagramUrl'
}[] = [
  { red: 'tiktok', nombre: 'TikTok', campo: 'tiktokUrl' },
  { red: 'facebook', nombre: 'Facebook', campo: 'facebookUrl' },
  { red: 'instagram', nombre: 'Instagram', campo: 'instagramUrl' }
]

function VistaPrevia({
  url,
  particion,
  onAbrir
}: {
  url: string
  particion: string
  onAbrir: () => void
}): React.JSX.Element {
  const contenedor = useRef<HTMLDivElement>(null)
  const { estado } = useArcanWebview(contenedor, url, particion, 'Vista previa de la web')
  return (
    <button
      type="button"
      onClick={onAbrir}
      aria-label="Abrir la web en grande"
      className="relative aspect-[16/10] w-full overflow-hidden rounded-[10px] border border-arcan-borde bg-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {/* Rendered at twice the size and scaled down, so the page lays out as on a desktop. */}
      <div
        ref={contenedor}
        className="pointer-events-none absolute top-0 left-0 h-[200%] w-[200%] origin-top-left scale-50"
      />
      {estado.fallo ? (
        <span className="absolute inset-0 flex items-center justify-center p-4 text-sm text-arcan-texto-3">
          No carga: {estado.fallo}
        </span>
      ) : null}
    </button>
  )
}

export function ArcanWeb({
  empresa,
  particion,
  onAbrir
}: {
  empresa: Empresa
  particion: string | undefined
  onAbrir: (pagina: PaginaNavegador) => void
}): React.JSX.Element {
  const url = empresa.webUrl
  const abrir = (): void => {
    if (url) {
      onAbrir({ titulo: `Web · ${empresa.nombre}`, url })
    }
  }
  return (
    <Vidrio titulo="Web">
      {!url ? (
        <TextoVacio>Aquí se verá la web cuando publiques una para esta empresa.</TextoVacio>
      ) : (
        <>
          {particion ? <VistaPrevia url={url} particion={particion} onAbrir={abrir} /> : null}
          <div className="flex flex-wrap items-center gap-2">
            <Boton variante="principal" onClick={abrir} disabled={!particion}>
              Abrir web
            </Boton>
            <Boton
              variante="fantasma"
              onClick={() => openAppHttpLink(url, { destination: 'system' })}
            >
              Abrir en el navegador del sistema
            </Boton>
          </div>
          <span className="truncate font-mono text-xs text-arcan-texto-3">{url}</span>
        </>
      )}
    </Vidrio>
  )
}

export function ArcanRedes({
  empresa,
  particion,
  version,
  onAbrir
}: {
  empresa: Empresa
  particion: string | undefined
  /** Bumped when the browser closes, so a fresh sign-in shows straight away. */
  version: number
  onAbrir: (pagina: PaginaNavegador) => void
}): React.JSX.Element {
  const { datos: sesiones } = useDatosArcan(`sesiones:${empresa.id}:${version}`, () =>
    llamar('redes.sesiones', { empresaId: empresa.id })
  )
  return (
    <Vidrio titulo="Redes">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {REDES.map(({ red, nombre, campo }) => {
          const url = empresa[campo]
          const conSesion = sesiones?.[red] === true
          return (
            <button
              key={red}
              type="button"
              disabled={!url || !particion}
              onClick={() => url && onAbrir({ titulo: `${nombre} · ${empresa.nombre}`, url })}
              className="flex min-h-16 flex-col items-start justify-center gap-1 rounded-[10px] border border-arcan-borde-fuerte bg-arcan-vidrio px-4 py-3 text-left transition-colors hover:bg-arcan-vidrio-alto focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
            >
              <span className="text-sm font-semibold">{nombre}</span>
              <span
                className={conSesion ? 'text-xs text-arcan-acento' : 'text-xs text-arcan-texto-3'}
              >
                {!url ? 'Sin enlace' : conSesion ? 'Sesión iniciada' : 'Sin sesión'}
              </span>
            </button>
          )
        })}
      </div>
      <p className="text-xs text-arcan-texto-3">
        Cada empresa tiene su propio navegador: la primera vez inicias sesión tú y se queda
        guardada. Arcan nunca escribe ni guarda contraseñas.
      </p>
    </Vidrio>
  )
}
