// The owner's saved WhatsApp chat, read-only. Opening it marks the new messages as seen in Arcan only.
import { invocar } from '../api.js'
import { anadir, avisar, h, hora, nombreDia } from '../dom.js'

const PRIMERA_PAGINA = 80
const MAS = 150
const limites = new Map()
const elegidos = new Map()

const ADJUNTOS = { audio: 'Nota de voz', archivo: 'Archivo', otro: 'Mensaje' }

function contenido(m) {
  if (m.tipo === 'imagen') {
    if (!m.archivo) {
      return [h('span', { class: 'adjunto' }, 'Foto (no se guardó)'), m.texto && `\n${m.texto}`]
    }
    const ver = h(
      'button',
      {
        class: 'boton plano',
        type: 'button',
        onClick: async () => {
          ver.classList.add('ocupado')
          try {
            const url = await invocar('whatsapp.imagen', { id: m.id })
            if (url) {
              ver.replaceWith(h('img', { src: url, alt: m.texto || 'Foto', loading: 'lazy' }))
            } else {
              ver.textContent = 'La foto ya no está en el ordenador'
            }
          } catch (error) {
            avisar(error.message, { error: true })
          } finally {
            ver.classList.remove('ocupado')
          }
        }
      },
      'Ver foto'
    )
    return [ver, m.texto && h('div', null, m.texto)]
  }
  if (m.tipo === 'texto') {
    return m.texto ?? ''
  }
  return [h('span', { class: 'adjunto' }, ADJUNTOS[m.tipo] ?? 'Mensaje'), m.texto && `\n${m.texto}`]
}

function burbuja(m, grupo) {
  return h(
    'div',
    { class: m.deMi ? 'burbuja mia' : 'burbuja' },
    grupo && !m.deMi && m.autor && h('span', { class: 'autor' }, m.autor),
    contenido(m),
    h('span', { class: 'hora' }, hora(m.ts))
  )
}

export async function pintarMensajes(el, empresa, ctx) {
  const contactos = empresa.contactos.filter((c) => c.whatsappJid && c.duenoId)
  if (!contactos.length) {
    anadir(
      el,
      h(
        'p',
        { class: 'vacio lista' },
        'Esta empresa no tiene ningún contacto de WhatsApp enlazado.'
      )
    )
    return
  }
  const duenoId = contactos.some((c) => c.duenoId === elegidos.get(empresa.id))
    ? elegidos.get(empresa.id)
    : contactos[0].duenoId
  const contacto = contactos.find((c) => c.duenoId === duenoId)
  const grupo = String(contacto.whatsappJid).endsWith('@g.us')
  const limite = limites.get(duenoId) ?? PRIMERA_PAGINA
  const { mensajes, hayMas } = await invocar('whatsapp.mensajes', { duenoId, limite })

  if (contactos.length > 1) {
    anadir(
      el,
      h(
        'div',
        { class: 'chips', role: 'group', 'aria-label': 'Contacto' },
        contactos.map((c) =>
          h(
            'button',
            {
              class: 'chip',
              type: 'button',
              'aria-pressed': String(c.duenoId === duenoId),
              onClick: () => {
                elegidos.set(empresa.id, c.duenoId)
                ctx.repintar()
              }
            },
            c.nombre
          )
        )
      )
    )
  }
  if (!mensajes.length) {
    anadir(
      el,
      h('p', { class: 'vacio lista' }, `Todavía no hay mensajes guardados de ${contacto.nombre}.`)
    )
    return
  }
  const chat = h('div', { class: 'chat' })
  let dia = null
  for (const m of mensajes) {
    const nombre = nombreDia(m.ts)
    if (nombre !== dia) {
      dia = nombre
      chat.append(h('div', { class: 'dia' }, nombre))
    }
    chat.append(burbuja(m, grupo))
  }
  anadir(
    el,
    hayMas &&
      h(
        'p',
        null,
        h(
          'button',
          {
            class: 'boton ancho',
            type: 'button',
            onClick: () => {
              limites.set(duenoId, limite + MAS)
              void ctx.repintar().then(() => window.scrollTo(0, 0))
            }
          },
          'Ver mensajes anteriores'
        )
      ),
    chat,
    h('p', { class: 'tenue pequeno vacio' }, 'Solo lectura. Para contestar, usa WhatsApp.')
  )
  if (!ctx.refrescando) {
    ctx.despues(() => window.scrollTo(0, document.documentElement.scrollHeight))
    void invocar('whatsapp.marcarVisto', { duenoIds: [duenoId] }).catch(() => undefined)
  }
}
