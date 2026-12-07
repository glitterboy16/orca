import { useState } from 'react'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import type { Tarea } from '../../../../shared/arcan/arcan-tipos'
import { llamar, mensajeDeError } from './arcan-cliente'
import { Boton, Entrada, TextoVacio } from './arcan-ui'

type TareaVista = Tarea & { empresaNombre?: string }

async function intentar(accion: () => Promise<unknown>, fallo: string): Promise<boolean> {
  try {
    await accion()
    return true
  } catch (e) {
    toast.error(`${fallo}: ${mensajeDeError(e)}`)
    return false
  }
}

export function ArcanTareas({
  tareas,
  empresaId,
  onAbrirEmpresa
}: {
  tareas: TareaVista[]
  /** With a company, the list lets you add and delete its tasks. */
  empresaId?: string
  onAbrirEmpresa?: (empresaId: string) => void
}): React.JSX.Element {
  const [texto, setTexto] = useState('')
  // Optimistic ticks, valid only while the stored value is still the one they were made against.
  const [marcas, setMarcas] = useState<Record<string, { desde: boolean; valor: boolean }>>({})
  const hecha = (t: TareaVista): boolean => {
    const marca = marcas[t.id]
    return marca && marca.desde === t.hecha ? marca.valor : t.hecha
  }
  const marcar = async (t: TareaVista, valor: boolean): Promise<void> => {
    setMarcas((m) => ({ ...m, [t.id]: { desde: t.hecha, valor } }))
    const ok = await intentar(
      () => llamar('tareas.marcar', { id: t.id, hecha: valor }),
      'No se ha marcado'
    )
    if (!ok) {
      setMarcas((m) => Object.fromEntries(Object.entries(m).filter(([id]) => id !== t.id)))
    }
  }

  const anadir = async (): Promise<void> => {
    if (!empresaId || !texto.trim()) {
      return
    }
    if (await intentar(() => llamar('tareas.crear', { empresaId, texto }), 'No se ha guardado')) {
      setTexto('')
    }
  }

  return (
    <div className="flex flex-col gap-3">
      {tareas.length === 0 ? <TextoVacio>No hay nada pendiente.</TextoVacio> : null}
      <ul className="flex flex-col gap-1">
        {tareas.map((tarea) => (
          <li key={tarea.id} className="group flex items-start gap-3 rounded-[10px] px-1 py-1.5">
            <input
              type="checkbox"
              checked={hecha(tarea)}
              aria-label={hecha(tarea) ? 'Marcar como pendiente' : 'Marcar como hecha'}
              onChange={(e) => void marcar(tarea, e.target.checked)}
              className="mt-0.5 size-4 shrink-0 accent-arcan-solido"
            />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span
                className={
                  hecha(tarea)
                    ? 'text-sm text-arcan-texto-3 line-through'
                    : 'text-sm text-foreground'
                }
              >
                {tarea.texto}
              </span>
              {tarea.empresaNombre && onAbrirEmpresa ? (
                <button
                  type="button"
                  onClick={() => onAbrirEmpresa(tarea.empresaId)}
                  className="self-start text-xs text-arcan-texto-2 hover:text-arcan-acento"
                >
                  {tarea.empresaNombre}
                </button>
              ) : null}
            </span>
            {empresaId ? (
              <button
                type="button"
                aria-label="Borrar tarea"
                onClick={() =>
                  void intentar(() => llamar('tareas.borrar', { id: tarea.id }), 'No se ha borrado')
                }
                className="rounded-md p-1 text-arcan-texto-3 opacity-0 group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </li>
        ))}
      </ul>
      {empresaId ? (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void anadir()
          }}
        >
          <Entrada
            aria-label="Nueva tarea"
            placeholder="Añadir tarea"
            value={texto}
            maxLength={2000}
            onChange={(e) => setTexto(e.target.value)}
          />
          <Boton type="submit" disabled={!texto.trim()}>
            Añadir
          </Boton>
        </form>
      ) : null}
    </div>
  )
}
