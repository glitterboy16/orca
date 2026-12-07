import { useState } from 'react'
import { Pencil } from 'lucide-react'
import { toast } from 'sonner'
import type { BovedaResumen, EmpresaFila } from '../../../../shared/arcan/arcan-tipos'
import { llamar, mensajeDeError, useDatosArcan } from './arcan-cliente'
import { abrirEmpresa, useArcanNavegacion } from './arcan-navegacion'
import { Boton, Entrada, Pastilla, TextoVacio, Vidrio } from './arcan-ui'
import { ArcanTareas } from './ArcanTareas'
import { NOMBRE_CONEXION, useEstadoWhatsapp } from './whatsapp/arcan-whatsapp-cliente'
import { ArcanNuevosBoveda } from './whatsapp/ArcanNuevosBoveda'
import { ArcanSincronizarWhatsapp } from './whatsapp/ArcanSincronizar'

export function ArcanResumenBoveda({
  boveda,
  empresas
}: {
  boveda: BovedaResumen
  empresas: EmpresaFila[]
}): React.JSX.Element {
  const ir = useArcanNavegacion((s) => s.ir)
  const { datos: tareas } = useDatosArcan(`pendientes:${boveda.id}`, () =>
    llamar('tareas.pendientesBoveda', { bovedaId: boveda.id })
  )
  const [renombrando, setRenombrando] = useState(false)
  const [nombre, setNombre] = useState(boveda.nombre)
  const { estado: whatsapp } = useEstadoWhatsapp()
  const conexion = whatsapp?.conexion ?? 'apagado'

  const renombrar = async (): Promise<void> => {
    if (!nombre.trim() || nombre.trim() === boveda.nombre) {
      setRenombrando(false)
      return
    }
    try {
      await llamar('bovedas.renombrar', { id: boveda.id, nombre })
      setRenombrando(false)
    } catch (e) {
      toast.error(`No se ha renombrado: ${mensajeDeError(e)}`)
    }
  }

  return (
    <div className="flex flex-col gap-7 px-10 py-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-2">
          {renombrando ? (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                void renombrar()
              }}
            >
              <Entrada
                aria-label="Nombre de la bóveda"
                autoFocus
                value={nombre}
                maxLength={200}
                onChange={(e) => setNombre(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setRenombrando(false)
                  }
                }}
              />
              <Boton variante="principal" type="submit">
                Guardar
              </Boton>
            </form>
          ) : (
            <div className="group flex items-center gap-2">
              <h1 className="arcan-titulo text-[32px] leading-tight">{boveda.nombre}</h1>
              <button
                type="button"
                aria-label="Renombrar bóveda"
                onClick={() => {
                  setNombre(boveda.nombre)
                  setRenombrando(true)
                }}
                className="rounded-md p-1.5 text-arcan-texto-3 opacity-0 group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100"
              >
                <Pencil className="size-4" />
              </button>
            </div>
          )}
          <p className="text-sm text-arcan-texto-2">
            Resumen de la bóveda: lo último que te han escrito y lo que tienes pendiente.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <ArcanSincronizarWhatsapp />
          <button
            type="button"
            onClick={() =>
              ir({
                tipo: 'ajustes',
                volverA: {
                  tipo: 'boveda',
                  bovedaId: boveda.id,
                  empresaId: null,
                  recienEntrada: false
                }
              })
            }
            className="rounded-full focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <Pastilla activa={conexion === 'conectado'}>
              WhatsApp: {NOMBRE_CONEXION[conexion].toLowerCase()}
            </Pastilla>
          </button>
        </div>
      </header>

      {empresas.length === 0 ? (
        <Vidrio titulo="Empieza por una empresa">
          <TextoVacio>
            Añade el primer local de esta bóveda con su dueño, su carpeta de proyecto y sus redes.
          </TextoVacio>
          <Boton
            variante="principal"
            className="self-start"
            onClick={() =>
              ir({ tipo: 'formulario', bovedaId: boveda.id, empresaId: null, tipoInicial: 'bar' })
            }
          >
            Añadir empresa
          </Boton>
        </Vidrio>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
          <ArcanNuevosBoveda boveda={boveda} empresas={empresas} conexion={conexion} />
          <Vidrio titulo="Pendiente">
            <ArcanTareas
              tareas={tareas ?? []}
              onAbrirEmpresa={(empresaId) => abrirEmpresa(boveda.id, empresaId)}
            />
          </Vidrio>
        </div>
      )}
    </div>
  )
}
