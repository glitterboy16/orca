import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import type { EmpresaEstado } from '../../../../../shared/arcan/arcan-tipos'
import { ESTADOS, llamar, mensajeDeError, TIPOS, useDatosArcan } from '../arcan-cliente'
import { abrirEmpresa, type ArcanPantalla } from '../arcan-navegacion'
import { AreaTexto, Boton, Campo, Entrada, Selector, Vidrio, Volver } from '../arcan-ui'
import { ArcanContactosCampos } from './ArcanContactosCampos'
import {
  borradorDe,
  borradorVacio,
  nuevaClave,
  validarBorrador,
  type Borrador,
  type ProyectoBorrador
} from './formulario-empresa'

type PantallaFormulario = Extract<ArcanPantalla, { tipo: 'formulario' }>

const REDES = [
  { campo: 'webUrl', etiqueta: 'Web', ejemplo: 'Dirección de la web' },
  { campo: 'instagramUrl', etiqueta: 'Instagram', ejemplo: 'Enlace al perfil de Instagram' },
  { campo: 'tiktokUrl', etiqueta: 'TikTok', ejemplo: 'Enlace al perfil de TikTok' },
  { campo: 'facebookUrl', etiqueta: 'Facebook', ejemplo: 'Enlace a la página de Facebook' }
] as const

export function ArcanFormularioEmpresa({
  pantalla
}: {
  pantalla: PantallaFormulario
}): React.JSX.Element {
  const { bovedaId, empresaId, tipoInicial } = pantalla
  const { datos: bovedas } = useDatosArcan('bovedas', () => llamar('bovedas.listar'))
  const { datos: duenos } = useDatosArcan('duenos', () => llamar('duenos.listar'))
  const { datos: empresa } = useDatosArcan(empresaId ? `empresa:${empresaId}` : null, () =>
    llamar('empresas.obtener', { id: empresaId ?? '' })
  )
  const [borrador, setBorrador] = useState<Borrador | null>(
    empresaId ? null : borradorVacio(tipoInicial)
  )
  const [guardando, setGuardando] = useState(false)
  const [confirmarBorrado, setConfirmarBorrado] = useState(false)

  useEffect(() => {
    if (empresa && borrador === null) {
      setBorrador(borradorDe(empresa))
    }
  }, [empresa, borrador])

  const boveda = bovedas?.find((b) => b.id === bovedaId)
  const volver = (): void => abrirEmpresa(bovedaId, empresaId)
  const poner = <K extends keyof Borrador>(campo: K, valor: Borrador[K]): void =>
    setBorrador((b) => (b ? { ...b, [campo]: valor } : b))

  if (!borrador) {
    return <div className="flex-1" />
  }

  const cambiarProyecto = (clave: string, cambio: Partial<ProyectoBorrador>): void =>
    poner(
      'proyectos',
      borrador.proyectos.map((p) => (p.clave === clave ? { ...p, ...cambio } : p))
    )

  const elegirCarpeta = async (proyecto: ProyectoBorrador | null): Promise<void> => {
    const ruta = await window.api.shell.pickDirectory({
      defaultPath: proyecto?.rutaLocal || undefined
    })
    if (!ruta) {
      return
    }
    if (proyecto) {
      cambiarProyecto(proyecto.clave, { rutaLocal: ruta, nombre: '' })
    } else {
      poner('proyectos', [
        ...borrador.proyectos,
        { clave: nuevaClave(), id: null, nombre: '', rutaLocal: ruta, repoUrl: null }
      ])
    }
  }

  const guardar = async (): Promise<void> => {
    const resultado = validarBorrador(borrador, bovedaId, empresaId)
    if ('error' in resultado) {
      toast.error(resultado.error)
      return
    }
    setGuardando(true)
    try {
      const { id } = await llamar('empresas.guardar', resultado.entrada)
      abrirEmpresa(bovedaId, id)
    } catch (e) {
      toast.error(`No se ha guardado: ${mensajeDeError(e)}`)
      setGuardando(false)
    }
  }

  const borrar = async (): Promise<void> => {
    if (!empresaId) {
      return
    }
    try {
      await llamar('empresas.borrar', { id: empresaId })
      abrirEmpresa(bovedaId, null)
    } catch (e) {
      toast.error(`No se ha borrado: ${mensajeDeError(e)}`)
    }
  }

  return (
    <div className="min-h-0 flex-1 scrollbar-sleek overflow-y-auto">
      <form
        className="mx-auto flex w-full max-w-4xl flex-col gap-7 px-10 py-8"
        onSubmit={(e) => {
          e.preventDefault()
          void guardar()
        }}
      >
        <Volver onClick={volver}>{empresa?.nombre ?? boveda?.nombre ?? 'Volver'}</Volver>
        <h1 className="arcan-titulo text-[32px] leading-tight">
          {empresaId ? 'Editar empresa' : 'Añadir empresa'}
        </h1>

        <Vidrio titulo="Empresa">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Campo etiqueta="Nombre" id="arcan-empresa-nombre">
              <Entrada
                id="arcan-empresa-nombre"
                autoFocus={!empresaId}
                required
                maxLength={200}
                placeholder="Nombre del local"
                value={borrador.nombre}
                onChange={(e) => poner('nombre', e.target.value)}
              />
            </Campo>
            <fieldset className="flex min-w-0 flex-col gap-1.5">
              <legend className="mb-1.5 text-xs text-arcan-texto-2">Tipo</legend>
              <div className="flex gap-2">
                {TIPOS.map((t) => (
                  <Boton
                    key={t.valor}
                    variante={borrador.tipo === t.valor ? 'principal' : 'secundario'}
                    aria-pressed={borrador.tipo === t.valor}
                    className="flex-1"
                    onClick={() => poner('tipo', t.valor)}
                  >
                    {t.nombre}
                  </Boton>
                ))}
              </div>
            </fieldset>
            <Campo etiqueta="Dirección" id="arcan-empresa-direccion">
              <Entrada
                id="arcan-empresa-direccion"
                maxLength={4000}
                value={borrador.direccion}
                onChange={(e) => poner('direccion', e.target.value)}
              />
            </Campo>
            <Campo etiqueta="Estado" id="arcan-empresa-estado">
              <Selector
                id="arcan-empresa-estado"
                value={borrador.estado}
                onChange={(e) =>
                  poner(
                    'estado',
                    ESTADOS.find((x) => x.valor === e.target.value)?.valor ??
                      ('sin_empezar' satisfies EmpresaEstado)
                  )
                }
              >
                {ESTADOS.map((x) => (
                  <option key={x.valor} value={x.valor}>
                    {x.nombre}
                  </option>
                ))}
              </Selector>
            </Campo>
            <Campo
              etiqueta="Otros nombres del local"
              id="arcan-empresa-alias"
              ayuda="Cómo lo llama el dueño en sus mensajes, separados por comas. Ayuda a repartir los resúmenes."
            >
              <Entrada
                id="arcan-empresa-alias"
                maxLength={4000}
                placeholder="Otros nombres, separados por comas"
                value={borrador.alias}
                onChange={(e) => poner('alias', e.target.value)}
              />
            </Campo>
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className="text-xs text-arcan-texto-2">Carpeta del proyecto</span>
              {borrador.proyectos.map((p) => (
                <div key={p.clave} className="flex gap-2">
                  <Entrada
                    readOnly
                    aria-label="Carpeta del proyecto"
                    value={p.rutaLocal}
                    className="font-mono text-xs"
                  />
                  <Boton onClick={() => void elegirCarpeta(p)}>Cambiar</Boton>
                  <Boton
                    variante="fantasma"
                    aria-label="Quitar carpeta"
                    onClick={() =>
                      poner(
                        'proyectos',
                        borrador.proyectos.filter((x) => x.clave !== p.clave)
                      )
                    }
                  >
                    <X className="size-4" />
                  </Boton>
                </div>
              ))}
              <Boton className="self-start" onClick={() => void elegirCarpeta(null)}>
                {borrador.proyectos.length === 0 ? 'Elegir carpeta' : '+ Añadir otra carpeta'}
              </Boton>
            </div>
            <div className="md:col-span-2">
              <Campo etiqueta="Notas" id="arcan-empresa-notas">
                <AreaTexto
                  id="arcan-empresa-notas"
                  maxLength={4000}
                  value={borrador.notas}
                  onChange={(e) => poner('notas', e.target.value)}
                />
              </Campo>
            </div>
          </div>
        </Vidrio>

        <Vidrio titulo="Dueño">
          <ArcanContactosCampos
            contactos={borrador.contactos}
            duenos={duenos ?? []}
            onChange={(contactos) => poner('contactos', contactos)}
          />
        </Vidrio>

        <Vidrio titulo="Web y redes">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {REDES.map((red) => (
              <Campo key={red.campo} etiqueta={red.etiqueta} id={`arcan-empresa-${red.campo}`}>
                <Entrada
                  id={`arcan-empresa-${red.campo}`}
                  inputMode="url"
                  maxLength={4000}
                  placeholder={red.ejemplo}
                  value={borrador[red.campo]}
                  onChange={(e) => poner(red.campo, e.target.value)}
                />
              </Campo>
            ))}
          </div>
        </Vidrio>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            {empresaId ? (
              confirmarBorrado ? (
                <div className="flex items-center gap-2">
                  <span className="text-sm text-arcan-texto-2">
                    Se borra de Arcan con sus tareas. Las carpetas del disco no se tocan.
                  </span>
                  <Boton variante="peligro" onClick={() => void borrar()}>
                    Sí, borrar
                  </Boton>
                  <Boton variante="fantasma" onClick={() => setConfirmarBorrado(false)}>
                    No
                  </Boton>
                </div>
              ) : (
                <Boton variante="peligro" onClick={() => setConfirmarBorrado(true)}>
                  Borrar empresa
                </Boton>
              )
            ) : null}
          </div>
          <div className="flex gap-2">
            <Boton variante="fantasma" onClick={volver}>
              Cancelar
            </Boton>
            <Boton variante="principal" type="submit" disabled={guardando}>
              Guardar empresa
            </Boton>
          </div>
        </div>
      </form>
    </div>
  )
}
