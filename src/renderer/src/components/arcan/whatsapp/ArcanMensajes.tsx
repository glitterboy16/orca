import { useEffect, useState } from 'react'
import { FileText, Mic, Paperclip } from 'lucide-react'
import { toast } from 'sonner'
import type { Contacto, Empresa } from '../../../../../shared/arcan/arcan-tipos'
import type { Mensaje } from '../../../../../shared/arcan/arcan-whatsapp-tipos'
import { llamar, mensajeDeError, telefonoDeJid, useDatosArcan } from '../arcan-cliente'
import { Boton, TextoVacio, Vidrio } from '../arcan-ui'
import { fechaLarga, hora, useEstadoWhatsapp, useImagenWhatsapp } from './arcan-whatsapp-cliente'

const POR_PAGINA = 150

export function abrirArchivo(id: string, enCarpeta: boolean): void {
  llamar('whatsapp.abrirArchivo', { id, enCarpeta }).catch((e: unknown) =>
    toast.error(mensajeDeError(e))
  )
}

export function contactosConWhatsapp(empresa: Empresa): Contacto[] {
  return empresa.contactos.filter((c) => c.whatsappJid)
}

export function ImagenMensaje({ id }: { id: string }): React.JSX.Element {
  const url = useImagenWhatsapp(id)
  if (url === undefined) {
    return <div className="h-40 w-56 rounded-[10px] bg-arcan-vidrio" />
  }
  if (url === null) {
    return <TextoVacio>No se puede mostrar esta foto.</TextoVacio>
  }
  return (
    <button
      type="button"
      onClick={() => abrirArchivo(id, false)}
      aria-label="Abrir la foto"
      className="self-start rounded-[10px] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <img
        src={url}
        alt="Foto de WhatsApp"
        className="max-h-64 max-w-[min(100%,22rem)] rounded-[10px]"
      />
    </button>
  )
}

function Adjunto({ mensaje }: { mensaje: Mensaje }): React.JSX.Element {
  const Icono = mensaje.tipo === 'audio' ? Mic : mensaje.tipo === 'archivo' ? FileText : Paperclip
  const nombre =
    mensaje.archivo ??
    (mensaje.tipo === 'audio' ? 'Nota de voz' : mensaje.tipo === 'imagen' ? 'Foto' : 'Archivo')
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <Icono className="size-4 shrink-0 text-arcan-texto-2" />
      <span className="min-w-0 truncate">{nombre}</span>
      {mensaje.archivo ? (
        <button
          type="button"
          onClick={() => abrirArchivo(mensaje.id, false)}
          className="text-arcan-acento underline-offset-4 hover:underline"
        >
          Abrir
        </button>
      ) : (
        <span className="text-xs text-arcan-texto-3">sin guardar</span>
      )}
    </div>
  )
}

function Burbuja({ mensaje }: { mensaje: Mensaje }): React.JSX.Element {
  const conFoto = mensaje.tipo === 'imagen' && mensaje.archivo
  const descripcion = mensaje.tipo === 'otro' || mensaje.tipo === 'texto'
  return (
    <div
      className={
        mensaje.deMi
          ? 'flex max-w-[75%] flex-col gap-1.5 self-end rounded-[14px] rounded-br-[4px] bg-arcan-acento/15 px-3.5 py-2'
          : 'flex max-w-[75%] flex-col gap-1.5 self-start rounded-[14px] rounded-bl-[4px] bg-arcan-vidrio-alto px-3.5 py-2'
      }
    >
      {mensaje.chatJid.endsWith('@g.us') && !mensaje.deMi && mensaje.autor ? (
        <span className="text-xs font-medium text-arcan-acento">{mensaje.autor}</span>
      ) : null}
      {conFoto ? <ImagenMensaje id={mensaje.id} /> : null}
      {!conFoto && !descripcion ? <Adjunto mensaje={mensaje} /> : null}
      {mensaje.texto ? (
        <p
          className={
            mensaje.tipo === 'otro'
              ? 'text-sm text-arcan-texto-2 italic'
              : 'text-sm break-words whitespace-pre-wrap'
          }
        >
          {mensaje.texto}
        </p>
      ) : null}
      <span className="self-end text-[11px] text-arcan-texto-3">{hora(mensaje.ts)}</span>
    </div>
  )
}

function Chat({ contacto, todos }: { contacto: Contacto; todos: string[] }): React.JSX.Element {
  const [limite, setLimite] = useState(POR_PAGINA)
  const { datos, error } = useDatosArcan(`mensajes:${contacto.duenoId}:${limite}`, () =>
    llamar('whatsapp.mensajes', { duenoId: contacto.duenoId, limite })
  )
  const ultimo = datos?.mensajes.at(-1)?.ts ?? null
  const clave = todos.join(',')

  // Opening the chat in Arcan clears the "new messages" dot for this company's contacts.
  useEffect(() => {
    if (ultimo !== null && clave) {
      void llamar('whatsapp.marcarVisto', { duenoIds: clave.split(',') }).catch(() => undefined)
    }
  }, [ultimo, clave])

  if (error) {
    return <TextoVacio>No he podido leer los mensajes: {error}</TextoVacio>
  }
  if (!datos) {
    return <div className="h-24" />
  }
  if (datos.mensajes.length === 0) {
    return (
      <TextoVacio>
        Aún no hay mensajes guardados de {contacto.nombre}. Saldrán aquí en cuanto escriba, y se
        quedan aunque WhatsApp los borre.
      </TextoVacio>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      {datos.hayMas ? (
        <Boton
          variante="fantasma"
          className="self-center"
          onClick={() => setLimite((l) => l + POR_PAGINA)}
        >
          Ver mensajes anteriores
        </Boton>
      ) : null}
      {datos.mensajes.map((m, i) => {
        const dia = fechaLarga(m.ts)
        const nuevoDia = i === 0 || fechaLarga(datos.mensajes[i - 1].ts) !== dia
        return (
          <div key={m.id} className="flex flex-col gap-2">
            {nuevoDia ? (
              <span className="my-2 self-center rounded-full border border-arcan-borde px-3 py-0.5 text-xs text-arcan-texto-2">
                {dia}
              </span>
            ) : null}
            <Burbuja mensaje={m} />
          </div>
        )
      })}
    </div>
  )
}

export function ArcanMensajes({ empresa }: { empresa: Empresa }): React.JSX.Element {
  const contactos = contactosConWhatsapp(empresa)
  const [elegido, setElegido] = useState(contactos[0]?.duenoId ?? null)
  const { estado } = useEstadoWhatsapp()
  const contacto = contactos.find((c) => c.duenoId === elegido) ?? contactos[0]

  if (!contacto) {
    return (
      <Vidrio titulo="Mensajes">
        <TextoVacio>
          Esta empresa no tiene ningún contacto con WhatsApp. Añádelo en Editar para guardar su
          chat.
        </TextoVacio>
      </Vidrio>
    )
  }
  return (
    <Vidrio
      titulo="Mensajes"
      acciones={
        contactos.length > 1 ? (
          <div role="tablist" aria-label="Contacto" className="flex gap-1">
            {contactos.map((c) => (
              <button
                key={c.duenoId}
                type="button"
                role="tab"
                aria-selected={c.duenoId === contacto.duenoId}
                onClick={() => setElegido(c.duenoId)}
                className={
                  c.duenoId === contacto.duenoId
                    ? 'rounded-full bg-arcan-vidrio-alto px-3 py-1 text-xs font-medium'
                    : 'rounded-full px-3 py-1 text-xs text-arcan-texto-2 hover:text-foreground'
                }
              >
                {c.nombre}
              </button>
            ))}
          </div>
        ) : null
      }
    >
      <p className="text-sm text-arcan-texto-2">
        Chat con <span className="text-foreground">{contacto.nombre}</span>
        {contacto.whatsappJid ? ` · ${telefonoDeJid(contacto.whatsappJid)}` : ''}
        {contacto.rol === 'dueno' && empresa.otrasDelDueno.length > 0
          ? ' · también se ve desde sus otras empresas'
          : ''}
      </p>
      {estado && estado.conexion !== 'conectado' ? (
        <TextoVacio>
          WhatsApp no está conectado ahora mismo: lo que ves es lo ya guardado. Revísalo en Ajustes.
        </TextoVacio>
      ) : null}
      <Chat key={contacto.duenoId} contacto={contacto} todos={contactos.map((c) => c.duenoId)} />
    </Vidrio>
  )
}
