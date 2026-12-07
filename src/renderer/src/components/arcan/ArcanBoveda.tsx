import { useEffect, useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { EmpresaFila } from '../../../../shared/arcan/arcan-tipos'
import { ArcanLogotipo } from './brand/ArcanLogotipo'
import { llamar, nombreEstado, TIPOS, useDatosArcan } from './arcan-cliente'
import { abrirEmpresa, useArcanNavegacion, type ArcanPantalla } from './arcan-navegacion'
import { Boton, Entrada, Etiqueta, PuntoNuevo, Selector, TextoVacio } from './arcan-ui'
import { ArcanResumenBoveda } from './ArcanResumenBoveda'
import { ArcanFicha } from './ficha/ArcanFicha'

type PantallaBoveda = Extract<ArcanPantalla, { tipo: 'boveda' }>

const normal = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

export function ArcanBoveda({ pantalla }: { pantalla: PantallaBoveda }): React.JSX.Element {
  const { bovedaId, empresaId, recienEntrada } = pantalla
  const ir = useArcanNavegacion((s) => s.ir)
  const { datos: bovedas } = useDatosArcan('bovedas', () => llamar('bovedas.listar'))
  const { datos: empresas, error } = useDatosArcan(`empresas:${bovedaId}`, () =>
    llamar('empresas.listar', { bovedaId })
  )
  const [busqueda, setBusqueda] = useState('')
  const [duenoFiltro, setDuenoFiltro] = useState('')
  const boveda = bovedas?.find((b) => b.id === bovedaId)

  useEffect(() => {
    if (bovedas && !boveda) {
      ir({ tipo: 'inicio' })
    }
  }, [bovedas, boveda, ir])

  // A vault with a single company opens its record straight away.
  useEffect(() => {
    if (recienEntrada && empresas) {
      ir({
        tipo: 'boveda',
        bovedaId,
        empresaId: empresas.length === 1 ? (empresas[0]?.id ?? null) : null,
        recienEntrada: false
      })
    }
  }, [recienEntrada, empresas, bovedaId, ir])

  const duenos = useMemo(() => {
    const vistos = new Map<string, string>()
    for (const e of empresas ?? []) {
      if (e.duenoId && e.duenoNombre) {
        vistos.set(e.duenoId, e.duenoNombre)
      }
    }
    return [...vistos].sort((a, b) => a[1].localeCompare(b[1], 'es'))
  }, [empresas])

  const visibles = useMemo(() => {
    const q = normal(busqueda.trim())
    return (empresas ?? []).filter(
      (e) =>
        (!duenoFiltro || e.duenoId === duenoFiltro) &&
        (!q || normal(e.nombre).includes(q) || normal(e.duenoNombre ?? '').includes(q))
    )
  }, [empresas, busqueda, duenoFiltro])

  const elegida = empresas?.some((e) => e.id === empresaId) ? empresaId : null

  return (
    <div className="flex min-h-0 flex-1">
      <nav
        aria-label="Empresas"
        className="flex w-[300px] shrink-0 flex-col gap-4 scrollbar-sleek overflow-y-auto border-r border-arcan-borde px-4 py-5"
      >
        <div className="px-1 pb-1 text-foreground">
          <ArcanLogotipo className="h-6" />
        </div>
        <button
          type="button"
          onClick={() => ir({ tipo: 'inicio' })}
          aria-label={`Cambiar de bóveda (ahora ${boveda?.nombre ?? ''})`}
          className="arcan-titulo flex min-h-11 items-center justify-between gap-2 rounded-[10px] border border-arcan-borde px-3 text-[15px] hover:bg-arcan-vidrio focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <span className="truncate">{boveda?.nombre ?? ''}</span>
          <ChevronDown className="size-3.5 shrink-0" aria-hidden />
        </button>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="arcan-buscar" className="text-xs text-arcan-texto-2">
            Buscar empresa o dueño
          </label>
          <Entrada
            id="arcan-buscar"
            type="search"
            placeholder="Buscar"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>

        {duenos.length > 1 ? (
          <Selector
            aria-label="Filtrar por dueño"
            value={duenoFiltro}
            onChange={(e) => setDuenoFiltro(e.target.value)}
          >
            <option value="">Todos los dueños</option>
            {duenos.map(([id, nombre]) => (
              <option key={id} value={id}>
                {nombre}
              </option>
            ))}
          </Selector>
        ) : null}

        {error ? <TextoVacio>No he podido leer las empresas: {error}</TextoVacio> : null}
        {empresas && empresas.length === 0 ? (
          <TextoVacio>Todavía no hay empresas en esta bóveda.</TextoVacio>
        ) : null}
        {empresas && empresas.length > 0 && visibles.length === 0 ? (
          <TextoVacio>Nada coincide con la búsqueda.</TextoVacio>
        ) : null}

        {TIPOS.map((tipo) => {
          const delGrupo = visibles.filter((e) => e.tipo === tipo.valor)
          return delGrupo.length > 0 ? (
            <div key={tipo.valor} className="flex flex-col gap-0.5">
              <div className="px-3 py-1">
                <Etiqueta>{tipo.grupo}</Etiqueta>
              </div>
              {delGrupo.map((empresa) => (
                <FilaEmpresa
                  key={empresa.id}
                  empresa={empresa}
                  activa={empresa.id === elegida}
                  onClick={() => abrirEmpresa(bovedaId, empresa.id)}
                />
              ))}
            </div>
          ) : null
        })}

        <div className="mt-auto flex flex-col gap-2 pt-2">
          <Boton
            onClick={() =>
              ir({ tipo: 'formulario', bovedaId, empresaId: null, tipoInicial: 'bar' })
            }
          >
            + Añadir empresa
          </Boton>
          <Boton variante="fantasma" onClick={() => ir({ tipo: 'ajustes', volverA: pantalla })}>
            Ajustes
          </Boton>
        </div>
      </nav>

      <main className="min-w-0 flex-1 scrollbar-sleek overflow-y-auto">
        {boveda && elegida ? (
          <ArcanFicha key={elegida} empresaId={elegida} boveda={boveda} />
        ) : null}
        {boveda && !elegida && empresas ? (
          <ArcanResumenBoveda boveda={boveda} empresas={empresas} />
        ) : null}
      </main>
    </div>
  )
}

function FilaEmpresa({
  empresa,
  activa,
  onClick
}: {
  empresa: EmpresaFila
  activa: boolean
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={activa ? 'page' : undefined}
      className={
        activa
          ? 'flex min-h-12 items-center gap-2.5 rounded-[10px] bg-arcan-vidrio-alto px-3 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
          : 'flex min-h-12 items-center gap-2.5 rounded-[10px] px-3 text-left hover:bg-arcan-vidrio focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
      }
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate font-medium">{empresa.nombre}</span>
        <span className="truncate text-xs text-arcan-texto-2">
          {empresa.duenoNombre ?? 'Sin dueño'} · {nombreEstado(empresa.estado)}
        </span>
      </span>
      {empresa.mensajesNuevos ? <PuntoNuevo /> : null}
    </button>
  )
}
