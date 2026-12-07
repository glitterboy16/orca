import { useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { toast } from 'sonner'
import type { Contacto, Empresa } from '../../../../../shared/arcan/arcan-tipos'
import type { ResumenDueno } from '../../../../../shared/arcan/arcan-whatsapp-tipos'
import { llamar, mensajeDeError, useDatosArcan } from '../arcan-cliente'
import { Boton, TextoVacio, Vidrio } from '../arcan-ui'
import { fechaCorta } from './arcan-whatsapp-cliente'
import { contactosConWhatsapp } from './ArcanMensajes'

function lineasDe(texto: string): { clave: string; texto: string }[] {
  const vistas = new Map<string, number>()
  const lineas: { clave: string; texto: string }[] = []
  for (const bruta of texto.split('\n')) {
    const linea = bruta.replace(/^\s*[-•*]\s*/, '').trim()
    if (linea) {
      const veces = (vistas.get(linea) ?? 0) + 1
      vistas.set(linea, veces)
      lineas.push({ clave: `${veces}:${linea}`, texto: linea })
    }
  }
  return lineas
}

function Notas({ texto }: { texto: string }): React.JSX.Element {
  return (
    <ul className="flex flex-col gap-1.5 text-sm">
      {lineasDe(texto).map((l) => (
        <li key={l.clave} className="flex gap-2">
          <span className="mt-2 size-1 shrink-0 rounded-full bg-arcan-texto-3" aria-hidden />
          <span className="min-w-0 break-words">{l.texto}</span>
        </li>
      ))}
    </ul>
  )
}

function Parte({
  titulo,
  texto,
  vacio
}: {
  titulo: string
  texto: string | null | undefined
  vacio: string
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-xs text-arcan-texto-2">{titulo}</h3>
      {texto ? <Notas texto={texto} /> : <TextoVacio>{vacio}</TextoVacio>}
    </div>
  )
}

function ResumenContacto({
  empresa,
  contacto,
  resumen,
  conNombre
}: {
  empresa: Empresa
  contacto: Contacto
  resumen: ResumenDueno | undefined
  conNombre: boolean
}): React.JSX.Element {
  const [ocupado, setOcupado] = useState(false)
  const actualizar = async (): Promise<void> => {
    setOcupado(true)
    try {
      await llamar('resumenes.actualizar', { duenoId: contacto.duenoId })
    } catch (e) {
      toast.error(`No se ha actualizado el resumen: ${mensajeDeError(e)}`)
    }
    setOcupado(false)
  }

  const hecho = Boolean(resumen && resumen.generadoTs !== null)
  const pendientes = resumen?.sinResumir ?? 0
  const otras = empresa.otrasDelDueno.length > 0 && contacto.rol === 'dueno'
  return (
    <div className="flex flex-col gap-4">
      {conNombre ? <p className="text-sm font-medium">{contacto.nombre}</p> : null}
      {hecho ? (
        <>
          <Parte
            titulo="Sobre esta empresa"
            texto={resumen?.porEmpresa[empresa.id]}
            vacio={`Nada sobre ${empresa.nombre} en lo que lleva escrito.`}
          />
          <Parte
            titulo={
              contacto.rol === 'dueno' ? 'General del dueño' : `General de ${contacto.nombre}`
            }
            texto={resumen?.general}
            vacio={
              otras ? 'Nada que no sea de una de sus empresas.' : 'Nada que no sea de esta empresa.'
            }
          />
        </>
      ) : (
        <TextoVacio>
          {pendientes > 0
            ? `Aún no hay resumen del chat con ${contacto.nombre}. Pulsa "Actualizar resumen" y Claude Code lo reparte entre ${otras ? 'sus empresas' : 'esta empresa'} y lo general.`
            : `Aún no hay mensajes guardados de ${contacto.nombre} que resumir.`}
        </TextoVacio>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-arcan-borde pt-3">
        <span className="text-xs text-arcan-texto-3">
          {ocupado
            ? 'Claude Code está leyendo el chat…'
            : [
                resumen?.hastaTs ? `Hasta el ${fechaCorta(resumen.hastaTs)}` : null,
                pendientes > 0
                  ? `${pendientes} ${pendientes === 1 ? 'mensaje' : 'mensajes'} sin resumir`
                  : hecho
                    ? 'Al día'
                    : null
              ]
                .filter(Boolean)
                .join(' · ')}
        </span>
        <Boton disabled={ocupado || pendientes === 0} onClick={() => void actualizar()}>
          {ocupado ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : null}
          Actualizar resumen
        </Boton>
      </div>
    </div>
  )
}

export function ArcanResumenWhatsapp({ empresa }: { empresa: Empresa }): React.JSX.Element {
  const contactos = contactosConWhatsapp(empresa)
  const duenoIds = contactos.map((c) => c.duenoId)
  const { datos, error } = useDatosArcan(
    duenoIds.length > 0 ? `resumenes:${duenoIds.join(',')}` : null,
    () => llamar('resumenes.obtener', { duenoIds })
  )

  return (
    <Vidrio titulo="Resumen de WhatsApp">
      {contactos.length === 0 ? (
        <TextoVacio>
          Esta empresa no tiene ningún contacto con WhatsApp. Añádelo en Editar y aquí saldrá un
          resumen de lo que te escriba.
        </TextoVacio>
      ) : null}
      {error ? <TextoVacio>No he podido leer el resumen: {error}</TextoVacio> : null}
      {datos
        ? contactos.map((c) => (
            <ResumenContacto
              key={c.duenoId}
              empresa={empresa}
              contacto={c}
              resumen={datos.find((r) => r.duenoId === c.duenoId)}
              conNombre={contactos.length > 1}
            />
          ))
        : null}
    </Vidrio>
  )
}
