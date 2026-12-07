import { toast } from 'sonner'
import type { Empresa, Proyecto } from '../../../../../shared/arcan/arcan-tipos'
import { aEntrada, llamar, mensajeDeError } from '../arcan-cliente'
import { Boton, TextoVacio } from '../arcan-ui'

async function guardarRuta(empresa: Empresa, proyecto: Proyecto | null): Promise<void> {
  const ruta = await window.api.shell.pickDirectory({
    defaultPath: proyecto?.rutaLocal ?? undefined
  })
  if (!ruta) {
    return
  }
  const entrada = aEntrada(empresa)
  entrada.proyectos = proyecto
    ? entrada.proyectos.map((p) => (p.id === proyecto.id ? { ...p, rutaLocal: ruta } : p))
    : [...entrada.proyectos, { id: null, nombre: '', rutaLocal: ruta, repoUrl: null }]
  try {
    await llamar('empresas.guardar', entrada)
  } catch (e) {
    toast.error(`No se ha guardado la carpeta: ${mensajeDeError(e)}`)
  }
}

async function abrirEnVsCode(empresa: Empresa, proyecto: Proyecto): Promise<void> {
  const ruta = proyecto.rutaLocal
  if (!ruta || !(await window.api.shell.pathExists(ruta, { wakeWslDistro: true }))) {
    toast.warning(
      ruta ? `No encuentro la carpeta ${ruta}.` : 'Este proyecto no tiene carpeta todavía.',
      {
        action: { label: 'Elegir carpeta', onClick: () => void guardarRuta(empresa, proyecto) }
      }
    )
    return
  }
  const resultado = await window.api.shell.openInExternalEditor({
    path: ruta,
    builtInEditorId: 'vscode',
    ownerHostId: 'local'
  })
  if (!resultado.ok) {
    toast.error(
      resultado.reason === 'launch-failed'
        ? 'No se ha podido abrir VS Code. Comprueba que el comando "code" está instalado.'
        : `No se ha podido abrir la carpeta (${resultado.reason}).`
    )
  }
}

export function ArcanProyectos({ empresa }: { empresa: Empresa }): React.JSX.Element {
  return (
    <div className="flex flex-col gap-3">
      {empresa.proyectos.length === 0 ? (
        <TextoVacio>Esta empresa aún no tiene carpeta de proyecto.</TextoVacio>
      ) : null}
      {empresa.proyectos.map((proyecto) => (
        <div
          key={proyecto.id}
          className="flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-arcan-borde px-3 py-2.5"
        >
          <div className="flex min-w-0 flex-col gap-0.5">
            <span className="truncate text-sm font-medium">{proyecto.nombre}</span>
            <span className="truncate font-mono text-xs text-arcan-texto-3">
              {proyecto.rutaLocal ?? 'Sin carpeta'}
            </span>
          </div>
          <div className="flex gap-2">
            <Boton variante="fantasma" onClick={() => void guardarRuta(empresa, proyecto)}>
              Cambiar carpeta
            </Boton>
            <Boton variante="principal" onClick={() => void abrirEnVsCode(empresa, proyecto)}>
              Abrir en VS Code
            </Boton>
          </div>
        </div>
      ))}
      <Boton
        variante="fantasma"
        className="self-start"
        onClick={() => void guardarRuta(empresa, null)}
      >
        + Añadir carpeta
      </Boton>
    </div>
  )
}
