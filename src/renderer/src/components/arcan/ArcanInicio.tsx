import { useState } from 'react'
import { toast } from 'sonner'
import { ArcanLogotipo } from './brand/ArcanLogotipo'
import { llamar, mensajeDeError, useDatosArcan } from './arcan-cliente'
import { abrirBoveda, useArcanNavegacion } from './arcan-navegacion'
import { Boton, Entrada, TextoVacio } from './arcan-ui'

function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`
}

export function ArcanInicio(): React.JSX.Element {
  const ir = useArcanNavegacion((s) => s.ir)
  const { datos: bovedas, error } = useDatosArcan('bovedas', () => llamar('bovedas.listar'))
  const [creando, setCreando] = useState(false)
  const [nombre, setNombre] = useState('')
  const [guardando, setGuardando] = useState(false)

  const crear = async (): Promise<void> => {
    if (!nombre.trim()) {
      return
    }
    setGuardando(true)
    try {
      const boveda = await llamar('bovedas.crear', { nombre })
      abrirBoveda(boveda.id)
    } catch (e) {
      toast.error(`No se ha creado la bóveda: ${mensajeDeError(e)}`)
      setGuardando(false)
    }
  }

  return (
    <div className="min-h-0 flex-1 scrollbar-sleek overflow-y-auto">
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-10 px-10 py-12">
        <header className="flex items-center justify-between gap-4">
          <h1 className="text-foreground">
            <ArcanLogotipo className="h-14" />
          </h1>
          <Boton
            variante="fantasma"
            onClick={() => ir({ tipo: 'ajustes', volverA: { tipo: 'inicio' } })}
          >
            Ajustes
          </Boton>
        </header>

        <section className="flex flex-col gap-5">
          <h2 className="arcan-titulo text-lg">Bóvedas</h2>
          {error ? <TextoVacio>No he podido leer las bóvedas: {error}</TextoVacio> : null}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-4">
            {(bovedas ?? []).map((boveda) => (
              <button
                key={boveda.id}
                type="button"
                onClick={() => abrirBoveda(boveda.id)}
                className="arcan-vidrio flex min-h-32 flex-col justify-between gap-4 p-5 text-left transition-colors hover:bg-arcan-vidrio-alto focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="arcan-titulo text-xl">{boveda.nombre}</span>
                <span className="flex flex-col gap-1 text-[13px] text-arcan-texto-2">
                  <span>{plural(boveda.empresas, 'empresa', 'empresas')}</span>
                  <span>
                    {plural(boveda.conMensajesNuevos, 'con mensajes nuevos', 'con mensajes nuevos')}
                    {' · '}
                    {plural(boveda.tareasPendientes, 'tarea pendiente', 'tareas pendientes')}
                  </span>
                </span>
              </button>
            ))}

            {creando ? (
              <form
                className="arcan-vidrio flex min-h-32 flex-col gap-3 p-5"
                onSubmit={(e) => {
                  e.preventDefault()
                  void crear()
                }}
              >
                <label htmlFor="arcan-nueva-boveda" className="text-xs text-arcan-texto-2">
                  Nombre de la bóveda
                </label>
                <Entrada
                  id="arcan-nueva-boveda"
                  autoFocus
                  value={nombre}
                  maxLength={200}
                  placeholder="Nombre de la bóveda"
                  onChange={(e) => setNombre(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setCreando(false)
                    }
                  }}
                />
                <div className="flex gap-2">
                  <Boton variante="principal" type="submit" disabled={!nombre.trim() || guardando}>
                    Crear
                  </Boton>
                  <Boton variante="fantasma" onClick={() => setCreando(false)}>
                    Cancelar
                  </Boton>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setNombre('')
                  setCreando(true)
                }}
                className="flex min-h-32 items-center justify-center rounded-2xl border border-dashed border-arcan-borde-fuerte text-sm font-medium text-arcan-texto-2 transition-colors hover:bg-arcan-vidrio hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                + Nueva bóveda
              </button>
            )}
          </div>
        </section>

        <p className="text-xs text-arcan-texto-3">
          Arcan abre directamente la última bóveda usada. Esta pantalla sale al cambiar de bóveda.
        </p>
      </div>
    </div>
  )
}
