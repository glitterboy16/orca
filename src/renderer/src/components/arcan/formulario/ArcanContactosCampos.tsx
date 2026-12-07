import { X } from 'lucide-react'
import type { ContactoRol, Dueno } from '../../../../../shared/arcan/arcan-tipos'
import type { WhatsappChat } from '../../../../../shared/arcan/arcan-whatsapp-tipos'
import { telefonoDeJid } from '../arcan-cliente'
import { Boton, Campo, Entrada, Selector } from '../arcan-ui'
import { ArcanElegirChat } from './ArcanElegirChat'
import { contactoVacio, type ContactoBorrador } from './formulario-empresa'

export function ArcanContactosCampos({
  contactos,
  duenos,
  onChange
}: {
  contactos: ContactoBorrador[]
  duenos: Dueno[]
  onChange: (contactos: ContactoBorrador[]) => void
}): React.JSX.Element {
  const cambiar = (clave: string, cambio: Partial<ContactoBorrador>): void =>
    onChange(contactos.map((c) => (c.clave === clave ? { ...c, ...cambio } : c)))

  const elegirDueno = (clave: string, duenoId: string): void => {
    const dueno = duenos.find((d) => d.id === duenoId)
    cambiar(
      clave,
      dueno
        ? {
            duenoId: dueno.id,
            nombre: dueno.nombre,
            jid: dueno.whatsappJid,
            nombreChat: null,
            telefono: telefonoDeJid(dueno.whatsappJid)
          }
        : { duenoId: null, nombre: '', jid: null, nombreChat: null, telefono: '' }
    )
  }

  // A chat that already belongs to someone in Arcan picks that person, so the chat stays one.
  const elegirChat = (contacto: ContactoBorrador, chat: WhatsappChat | null): void => {
    if (!chat) {
      cambiar(contacto.clave, { jid: null, nombreChat: null, telefono: '' })
      return
    }
    const otros = new Set(contactos.filter((c) => c.clave !== contacto.clave).map((c) => c.duenoId))
    const dueno = duenos.find((d) => d.whatsappJid === chat.jid && !otros.has(d.id))
    const telefono = chat.grupo ? '' : telefonoDeJid(chat.jid)
    cambiar(
      contacto.clave,
      dueno && dueno.id !== contacto.duenoId
        ? {
            duenoId: dueno.id,
            nombre: dueno.nombre,
            jid: chat.jid,
            nombreChat: chat.nombre,
            telefono
          }
        : {
            jid: chat.jid,
            nombreChat: chat.nombre,
            telefono,
            nombre: contacto.nombre.trim() ? contacto.nombre : chat.nombre
          }
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-arcan-texto-2">
        Elige un dueño que ya exista para compartir su chat de WhatsApp entre sus empresas, o crea
        uno nuevo y enlázalo con uno de tus chats.
      </p>
      {contactos.map((contacto, i) => {
        const id = `arcan-contacto-${contacto.clave}`
        const ocupados = new Set(
          contactos.filter((c) => c.clave !== contacto.clave).map((c) => c.duenoId)
        )
        return (
          <div
            key={contacto.clave}
            className={
              i === 0
                ? 'grid grid-cols-1 gap-4 md:grid-cols-2'
                : 'grid grid-cols-1 gap-4 border-t border-arcan-borde pt-5 md:grid-cols-2'
            }
          >
            <Campo etiqueta={i === 0 ? 'Dueño' : 'Contacto'} id={`${id}-elegir`}>
              <div className="flex gap-2">
                <Selector
                  id={`${id}-elegir`}
                  value={contacto.duenoId ?? ''}
                  onChange={(e) => elegirDueno(contacto.clave, e.target.value)}
                >
                  <option value="">{i === 0 ? '+ Nuevo dueño' : '+ Nuevo contacto'}</option>
                  {duenos
                    .filter((d) => !ocupados.has(d.id))
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.nombre}
                      </option>
                    ))}
                </Selector>
                {i > 0 ? (
                  <Boton
                    variante="fantasma"
                    aria-label="Quitar contacto"
                    onClick={() => onChange(contactos.filter((c) => c.clave !== contacto.clave))}
                  >
                    <X className="size-4" />
                  </Boton>
                ) : null}
              </div>
            </Campo>
            <Campo etiqueta="Nombre" id={`${id}-nombre`}>
              <Entrada
                id={`${id}-nombre`}
                value={contacto.nombre}
                maxLength={200}
                placeholder="Cómo lo llamas"
                onChange={(e) => cambiar(contacto.clave, { nombre: e.target.value })}
              />
            </Campo>
            <Campo
              etiqueta="Chat de WhatsApp"
              id={`${id}-telefono`}
              ayuda={
                contacto.duenoId
                  ? 'Si cambias su nombre o su chat, cambia en todas sus empresas.'
                  : undefined
              }
            >
              <ArcanElegirChat
                id={`${id}-telefono`}
                jid={contacto.jid}
                nombreChat={contacto.nombreChat}
                telefono={contacto.telefono}
                onElegir={(chat) => elegirChat(contacto, chat)}
                onTelefono={(telefono) =>
                  cambiar(contacto.clave, { telefono, jid: null, nombreChat: null })
                }
              />
            </Campo>
            {i > 0 ? (
              <Campo etiqueta="Papel" id={`${id}-rol`}>
                <Selector
                  id={`${id}-rol`}
                  value={contacto.rol}
                  onChange={(e) =>
                    cambiar(contacto.clave, {
                      rol:
                        e.target.value === 'dueno' ? 'dueno' : ('encargado' satisfies ContactoRol)
                    })
                  }
                >
                  <option value="encargado">Encargado</option>
                  <option value="dueno">Dueño</option>
                </Selector>
              </Campo>
            ) : null}
          </div>
        )
      })}
      <Boton
        variante="fantasma"
        className="self-start"
        onClick={() => onChange([...contactos, contactoVacio('encargado')])}
      >
        + Añadir otro contacto
      </Boton>
    </div>
  )
}
