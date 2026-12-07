import { useState } from 'react'
import type { BovedaResumen, Empresa } from '../../../../../shared/arcan/arcan-tipos'
import { grupoTipo, llamar, nombreEstado, useDatosArcan } from '../arcan-cliente'
import { abrirEmpresa, useArcanNavegacion } from '../arcan-navegacion'
import { Boton, Pastilla, TextoVacio, Vidrio } from '../arcan-ui'
import { ArcanFichaResumen } from './ArcanFichaResumen'
import { ArcanNavegador, type PaginaNavegador } from './ArcanNavegador'

const PESTANAS = ['Resumen', 'Mensajes', 'Archivos'] as const
type Pestana = (typeof PESTANAS)[number]

export function ArcanFicha({
  empresaId,
  boveda
}: {
  empresaId: string
  boveda: BovedaResumen
}): React.JSX.Element {
  const ir = useArcanNavegacion((s) => s.ir)
  const { datos: empresa, error } = useDatosArcan(`empresa:${empresaId}`, () =>
    llamar('empresas.obtener', { id: empresaId })
  )
  const [pestana, setPestana] = useState<Pestana>('Resumen')
  const [pagina, setPagina] = useState<PaginaNavegador | null>(null)
  const [versionSesiones, setVersionSesiones] = useState(0)
  // The profile is created on first use, so companies without links never get one.
  const conEnlaces = Boolean(
    empresa && (empresa.webUrl || empresa.tiktokUrl || empresa.facebookUrl || empresa.instagramUrl)
  )
  const { datos: perfil, error: errorPerfil } = useDatosArcan(
    conEnlaces ? `perfil:${empresaId}` : null,
    () => llamar('redes.perfil', { empresaId })
  )

  if (error) {
    return (
      <div className="px-10 py-8">
        <TextoVacio>No he podido abrir la empresa: {error}</TextoVacio>
      </div>
    )
  }
  if (!empresa) {
    return <div className="px-10 py-8" />
  }
  if (pagina && perfil) {
    return (
      <ArcanNavegador
        pagina={pagina}
        particion={perfil.particion}
        onCerrar={() => {
          setPagina(null)
          setVersionSesiones((v) => v + 1)
        }}
      />
    )
  }

  return (
    <div className="flex flex-col gap-7 px-10 py-8">
      <header className="flex flex-col gap-3">
        <nav aria-label="Ruta" className="text-sm text-arcan-texto-2">
          <button
            type="button"
            onClick={() => abrirEmpresa(boveda.id, null)}
            className="hover:text-foreground"
          >
            {boveda.nombre}
          </button>
          <span aria-hidden> / </span>
          <span>{grupoTipo(empresa.tipo)}</span>
        </nav>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-2">
            <h1 className="arcan-titulo text-[32px] leading-tight">{empresa.nombre}</h1>
            <LineaDueno empresa={empresa} />
          </div>
          <div className="flex items-center gap-3">
            <Pastilla activa={empresa.estado === 'publicado'}>
              {nombreEstado(empresa.estado)}
            </Pastilla>
            <Boton
              onClick={() =>
                ir({
                  tipo: 'formulario',
                  bovedaId: empresa.bovedaId,
                  empresaId: empresa.id,
                  tipoInicial: empresa.tipo
                })
              }
            >
              Editar
            </Boton>
          </div>
        </div>
      </header>

      <div role="tablist" aria-label="Secciones" className="flex gap-1 border-b border-arcan-borde">
        {PESTANAS.map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={pestana === p}
            onClick={() => setPestana(p)}
            className={
              pestana === p
                ? '-mb-px border-b-2 border-arcan-acento px-3 pb-2.5 text-sm font-medium text-foreground'
                : '-mb-px border-b-2 border-transparent px-3 pb-2.5 text-sm text-arcan-texto-2 hover:text-foreground'
            }
          >
            {p}
          </button>
        ))}
      </div>

      <div role="tabpanel" aria-label={pestana}>
        {pestana === 'Resumen' ? (
          <ArcanFichaResumen
            empresa={empresa}
            navegador={{
              particion: perfil?.particion,
              error: errorPerfil,
              version: versionSesiones,
              abrir: setPagina
            }}
          />
        ) : null}
        {pestana === 'Mensajes' ? (
          <Vidrio titulo="Mensajes">
            <TextoVacio>
              Cuando conectes WhatsApp, aquí verás el historial guardado del chat de{' '}
              {empresa.contactos[0]?.nombre ?? 'su dueño'}, aunque WhatsApp lo borre.
            </TextoVacio>
          </Vidrio>
        ) : null}
        {pestana === 'Archivos' ? (
          <Vidrio titulo="Archivos">
            <TextoVacio>Aquí saldrán las fotos y documentos que te mande por WhatsApp.</TextoVacio>
          </Vidrio>
        ) : null}
      </div>
    </div>
  )
}

function LineaDueno({ empresa }: { empresa: Empresa }): React.JSX.Element {
  const dueno = empresa.contactos.find((c) => c.rol === 'dueno') ?? empresa.contactos[0]
  if (!dueno) {
    return <p className="text-sm text-arcan-texto-2">Sin dueño asignado</p>
  }
  return (
    <p className="text-sm text-arcan-texto-2">
      Dueño: <span className="text-foreground">{dueno.nombre}</span>
      {empresa.otrasDelDueno.length > 0 ? (
        <>
          {' · también lleva '}
          {empresa.otrasDelDueno.map((otra, i) => (
            <span key={otra.id}>
              {i > 0 ? (i === empresa.otrasDelDueno.length - 1 ? ' y ' : ', ') : null}
              <button
                type="button"
                onClick={() => abrirEmpresa(otra.bovedaId, otra.id)}
                className="text-foreground underline decoration-arcan-borde-fuerte underline-offset-4 hover:text-arcan-acento"
              >
                {otra.nombre}
              </button>
            </span>
          ))}
        </>
      ) : null}
    </p>
  )
}
