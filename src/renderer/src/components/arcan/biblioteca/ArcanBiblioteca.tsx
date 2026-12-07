import { useState } from 'react'
import type { ApartadoBiblioteca } from '../../../../../shared/arcan/arcan-biblioteca-tipos'
import type { Empresa } from '../../../../../shared/arcan/arcan-tipos'
import { llamar, useDatosArcan } from '../arcan-cliente'
import { TextoVacio, Vidrio } from '../arcan-ui'
import { ArcanAssets } from './ArcanAssets'
import { ArcanSeccionBiblioteca, SECCIONES } from './ArcanSeccionBiblioteca'

const APARTADOS: { clave: ApartadoBiblioteca; nombre: string }[] = [
  { clave: 'asset', nombre: 'Assets' },
  { clave: 'contacto', nombre: 'Contactos' },
  { clave: 'credencial', nombre: 'Credenciales' },
  { clave: 'dato', nombre: 'Datos' }
]

export function ArcanBiblioteca({ empresa }: { empresa: Empresa }): React.JSX.Element {
  const [apartado, setApartado] = useState<ApartadoBiblioteca>('asset')
  const { datos, error } = useDatosArcan(`biblioteca:${empresa.id}`, () =>
    llamar('biblioteca.listar', { empresaId: empresa.id })
  )
  const de = (clave: ApartadoBiblioteca) => (datos ?? []).filter((e) => e.apartado === clave)

  return (
    <div className="flex flex-col gap-5">
      <div
        role="tablist"
        aria-label="Apartados de la biblioteca"
        className="flex flex-wrap gap-1.5"
      >
        {APARTADOS.map((a) => {
          const n = de(a.clave).length
          return (
            <button
              key={a.clave}
              type="button"
              role="tab"
              aria-selected={apartado === a.clave}
              onClick={() => setApartado(a.clave)}
              className={
                apartado === a.clave
                  ? 'flex items-center gap-2 rounded-full bg-arcan-vidrio-alto px-4 py-1.5 text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
                  : 'flex items-center gap-2 rounded-full px-4 py-1.5 text-sm text-arcan-texto-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
              }
            >
              {a.nombre}
              {n > 0 ? <span className="text-xs text-arcan-texto-3">{n}</span> : null}
            </button>
          )
        })}
      </div>
      {error ? <TextoVacio>No he podido leer la biblioteca: {error}</TextoVacio> : null}
      {apartado === 'asset' ? (
        <ArcanAssets empresa={empresa} assets={de('asset')} />
      ) : (
        <Vidrio titulo={SECCIONES[apartado].nombre}>
          <ArcanSeccionBiblioteca
            key={apartado}
            apartado={apartado}
            empresaId={empresa.id}
            elementos={de(apartado)}
          />
        </Vidrio>
      )}
    </div>
  )
}
