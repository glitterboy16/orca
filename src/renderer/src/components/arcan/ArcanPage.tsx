import { useEffect, useState } from 'react'
import { llamar, mensajeDeError } from './arcan-cliente'
import { useArcanNavegacion } from './arcan-navegacion'
import { ArcanInicio } from './ArcanInicio'
import { ArcanBoveda } from './ArcanBoveda'
import { ArcanFormularioEmpresa } from './formulario/ArcanFormularioEmpresa'
import { ArcanAjustes } from './ArcanAjustes'
import { Boton } from './arcan-ui'
import { ArcanAvisoWhatsapp } from './whatsapp/ArcanAvisoWhatsapp'

export default function ArcanPage(): React.JSX.Element {
  const pantalla = useArcanNavegacion((s) => s.pantalla)
  const ir = useArcanNavegacion((s) => s.ir)
  const [errorArranque, setErrorArranque] = useState<string | null>(null)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    if (pantalla.tipo !== 'arranque') {
      return
    }
    let vigente = true
    void (async () => {
      try {
        const [estado, bovedas] = await Promise.all([
          llamar('estado.obtener'),
          llamar('bovedas.listar')
        ])
        if (!vigente) {
          return
        }
        const ultima = bovedas.find((b) => b.id === estado.ultimaBovedaId)
        const elegida = ultima ?? (bovedas.length === 1 ? bovedas[0] : undefined)
        ir(
          elegida
            ? { tipo: 'boveda', bovedaId: elegida.id, empresaId: null, recienEntrada: true }
            : { tipo: 'inicio' }
        )
      } catch (error) {
        if (vigente) {
          setErrorArranque(mensajeDeError(error))
        }
      }
    })()
    return () => {
      vigente = false
    }
  }, [pantalla.tipo, ir, intento])

  return (
    <div className="arcan-malla flex h-full min-h-0 w-full flex-col overflow-hidden text-foreground">
      <ArcanAvisoWhatsapp />
      {pantalla.tipo === 'arranque' ? (
        errorArranque ? (
          <div className="m-auto flex max-w-md flex-col items-center gap-4 p-8 text-center">
            <p className="text-sm text-arcan-texto-2">
              No he podido abrir los datos de Arcan: {errorArranque}
            </p>
            <div className="flex gap-2">
              <Boton
                onClick={() => {
                  setErrorArranque(null)
                  setIntento((n) => n + 1)
                }}
              >
                Reintentar
              </Boton>
              <Boton onClick={() => ir({ tipo: 'ajustes', volverA: { tipo: 'arranque' } })}>
                Ajustes
              </Boton>
            </div>
          </div>
        ) : null
      ) : null}
      {pantalla.tipo === 'inicio' ? <ArcanInicio /> : null}
      {pantalla.tipo === 'boveda' ? <ArcanBoveda pantalla={pantalla} /> : null}
      {pantalla.tipo === 'formulario' ? <ArcanFormularioEmpresa pantalla={pantalla} /> : null}
      {pantalla.tipo === 'ajustes' ? <ArcanAjustes volverA={pantalla.volverA} /> : null}
    </div>
  )
}
