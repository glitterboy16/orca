import type { Empresa } from '../../../../../shared/arcan/arcan-tipos'
import { nombreTipo, telefonoDeJid } from '../arcan-cliente'
import { TextoVacio, Vidrio } from '../arcan-ui'
import { ArcanTareas } from '../ArcanTareas'
import { ArcanProyectos } from './ArcanProyectos'

function Dato({
  nombre,
  children
}: {
  nombre: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-arcan-texto-2">{nombre}</dt>
      <dd className="text-sm break-words whitespace-pre-line text-foreground">{children}</dd>
    </div>
  )
}

export function ArcanFichaResumen({ empresa }: { empresa: Empresa }): React.JSX.Element {
  const [principal, ...otros] = empresa.contactos
  return (
    <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-5">
        <Vidrio titulo="Datos">
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Dato nombre="Contacto de WhatsApp">
              {principal
                ? `${principal.nombre}${principal.whatsappJid ? ` · ${telefonoDeJid(principal.whatsappJid)}` : ''}`
                : 'Sin contacto'}
            </Dato>
            <Dato nombre="Tipo">{nombreTipo(empresa.tipo)}</Dato>
            <Dato nombre="Dirección">{empresa.direccion ?? '—'}</Dato>
            {empresa.alias.length > 0 ? (
              <Dato nombre="También lo llama">{empresa.alias.join(', ')}</Dato>
            ) : null}
            {otros.length > 0 ? (
              <Dato nombre="Otros contactos">
                {otros
                  .map(
                    (c) =>
                      `${c.nombre} (${c.rol === 'dueno' ? 'dueño' : 'encargado'})${c.whatsappJid ? ` · ${telefonoDeJid(c.whatsappJid)}` : ''}`
                  )
                  .join('\n')}
              </Dato>
            ) : null}
            <div className="sm:col-span-2">
              <Dato nombre="Notas">{empresa.notas ?? '—'}</Dato>
            </div>
          </dl>
        </Vidrio>
        <Vidrio titulo="Proyectos">
          <ArcanProyectos empresa={empresa} />
        </Vidrio>
      </div>
      <div className="flex min-w-0 flex-col gap-5">
        <Vidrio titulo="Resumen de WhatsApp">
          <TextoVacio>
            Cuando WhatsApp esté conectado, aquí tendrás un resumen sobre {empresa.nombre} y otro
            general del dueño.
          </TextoVacio>
        </Vidrio>
        <Vidrio titulo="Pendiente">
          <ArcanTareas tareas={empresa.tareas} empresaId={empresa.id} />
        </Vidrio>
      </div>
    </div>
  )
}
