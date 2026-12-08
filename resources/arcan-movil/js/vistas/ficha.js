// A company: summary from WhatsApp, its messages, its tasks and its data, as tabs.
import { api, invocar } from '../api.js'
import { anadir, avisar, conBoton, ESTADOS, h, haceTiempo, plural, TIPOS } from '../dom.js'
import { ICONOS } from '../iconos.js'
import { pintarDatos } from './ficha-datos.js'
import { pintarMensajes } from './mensajes.js'
import { filaTarea } from './tareas.js'

const PESTANAS = [
  ['resumen', 'Resumen'],
  ['mensajes', 'Mensajes'],
  ['tareas', 'Tareas'],
  ['datos', 'Datos']
]

function bloqueResumen(titulo, texto, vacio) {
  return h(
    'div',
    null,
    h('p', { class: 'etiqueta' }, titulo),
    h('p', { class: texto ? 'texto-largo' : 'tenue' }, texto || vacio)
  )
}

function tarjetaResumen(empresa, contacto, resumen, enCurso, ctx) {
  const actualizando = enCurso.enCurso.includes(contacto.duenoId)
  const error = enCurso.errores[contacto.duenoId]
  const boton = h(
    'button',
    {
      class: actualizando ? 'boton ancho ocupado' : 'boton ancho',
      type: 'button',
      onClick: () =>
        conBoton(boton, async () => {
          await api.actualizarResumen(contacto.duenoId)
          avisar('Claude está resumiendo en el ordenador. Tarda un par de minutos.', { ms: 5000 })
          ctx.repintar()
        })
    },
    actualizando ? 'Resumiendo…' : 'Actualizar resumen'
  )
  const meta = resumen?.generadoTs
    ? `Resumido ${haceTiempo(resumen.generadoTs)} · ${plural(resumen.sinResumir, 'mensaje', 'mensajes')} sin resumir`
    : resumen?.sinResumir
      ? `${plural(resumen.sinResumir, 'mensaje', 'mensajes')} sin resumir todavía`
      : 'Sin mensajes guardados todavía'
  return h(
    'section',
    { class: 'tarjeta' },
    h(
      'div',
      { class: 'tarjeta-cabecera' },
      h('h2', null, contacto.nombre),
      h('span', { class: 'fila-lado' }, contacto.rol === 'encargado' ? 'Encargado' : 'Dueño')
    ),
    bloqueResumen(
      `Sobre ${empresa.nombre}`,
      resumen?.porEmpresa?.[empresa.id],
      'Nada sobre esta empresa en los mensajes resumidos.'
    ),
    h('div', { class: 'seccion' }),
    bloqueResumen('General', resumen?.general, 'Nada general.'),
    h('p', { class: 'tenue pequeno' }, meta),
    error && h('p', { class: 'pequeno', role: 'alert' }, error),
    contacto.whatsappJid && h('p', null, boton)
  )
}

async function pintarResumen(el, empresa, ctx) {
  const contactos = empresa.contactos.filter((c) => c.duenoId)
  const ids = [...new Set(contactos.map((c) => c.duenoId))]
  const [resumenes, enCurso] = await Promise.all([
    ids.length ? invocar('resumenes.obtener', { duenoIds: ids }) : [],
    api.resumenesEnCurso()
  ])
  if (enCurso.enCurso.some((id) => ids.includes(id))) {
    ctx.pronto(4_000)
  }
  const porDueno = new Map(resumenes.map((r) => [r.duenoId, r]))
  const pendientes = empresa.tareas.filter((t) => !t.hecha)
  anadir(
    el,
    contactos.length
      ? contactos.map((c) => tarjetaResumen(empresa, c, porDueno.get(c.duenoId), enCurso, ctx))
      : h('p', { class: 'vacio lista' }, 'Esta empresa no tiene dueño ni contactos todavía.'),
    h(
      'div',
      { class: 'seccion' },
      h('h2', { class: 'etiqueta' }, 'Pendiente'),
      pendientes.length > 3 &&
        h('a', { href: `#/empresa/${encodeURIComponent(empresa.id)}/tareas` }, 'Ver todas')
    ),
    pendientes.length
      ? h(
          'ul',
          { class: 'lista' },
          pendientes.slice(0, 3).map((t) => h('li', null, filaTarea(t, ctx)))
        )
      : h('p', { class: 'vacio lista' }, 'Nada pendiente.')
  )
}

function pintarTareas(el, empresa, ctx) {
  const pendientes = empresa.tareas.filter((t) => !t.hecha)
  const hechas = empresa.tareas.filter((t) => t.hecha)
  const texto = h('input', {
    class: 'entrada',
    placeholder: 'Nueva tarea',
    maxlength: '2000',
    enterkeyhint: 'done',
    'aria-label': 'Nueva tarea'
  })
  const botonAnadir = h('button', { class: 'boton principal', type: 'submit' }, 'Añadir')
  anadir(
    el,
    h(
      'form',
      {
        class: 'nueva-tarea',
        onSubmit: (e) => {
          e.preventDefault()
          if (!texto.value.trim()) {
            return
          }
          void conBoton(botonAnadir, async () => {
            await invocar('tareas.crear', { empresaId: empresa.id, texto: texto.value.trim() })
            texto.value = ''
            texto.blur()
            ctx.repintar()
          })
        }
      },
      texto,
      botonAnadir
    ),
    pendientes.length
      ? h(
          'ul',
          { class: 'lista' },
          pendientes.map((t) => h('li', null, filaTarea(t, ctx)))
        )
      : h('p', { class: 'vacio lista' }, 'Nada pendiente.'),
    hechas.length > 0 && [
      h('div', { class: 'seccion' }, h('h2', { class: 'etiqueta' }, `Hechas (${hechas.length})`)),
      h(
        'ul',
        { class: 'lista' },
        hechas.map((t) => h('li', null, filaTarea(t, ctx, { conBorrar: true })))
      )
    ]
  )
}

export async function vistaFicha(el, [id, pestana = 'resumen'], ctx) {
  const empresa = await invocar('empresas.obtener', { id })
  if (!empresa) {
    anadir(el, h('p', { class: 'vacio lista' }, 'Esa empresa ya no existe.'))
    return
  }
  const actual = PESTANAS.some(([p]) => p === pestana) ? pestana : 'resumen'
  const duenos = empresa.contactos.filter((c) => c.rol === 'dueno').map((c) => c.nombre)
  const volver = h(
    'button',
    {
      class: 'volver',
      type: 'button',
      html: ICONOS.volver,
      onClick: () => {
        location.hash = `#/empresas/${encodeURIComponent(empresa.bovedaId)}`
      }
    },
    'Empresas'
  )
  const contenido = h('div')
  anadir(
    el,
    h('header', { class: 'cabecera' }, volver),
    h(
      'div',
      { class: 'titulo-grande' },
      h('p', { class: 'etiqueta' }, `${TIPOS[empresa.tipo]} · ${ESTADOS[empresa.estado]}`),
      h('h1', null, empresa.nombre),
      duenos.length > 0 && h('p', null, duenos.join(', '))
    ),
    h(
      'div',
      { class: 'segmentos', role: 'tablist' },
      PESTANAS.map(([clave, nombre]) =>
        h(
          'button',
          {
            type: 'button',
            role: 'tab',
            'aria-selected': String(clave === actual),
            onClick: () => location.replace(`#/empresa/${encodeURIComponent(id)}/${clave}`)
          },
          nombre
        )
      )
    ),
    contenido
  )
  if (actual === 'resumen') {
    await pintarResumen(contenido, empresa, ctx)
  } else if (actual === 'mensajes') {
    await pintarMensajes(contenido, empresa, ctx)
  } else if (actual === 'tareas') {
    pintarTareas(contenido, empresa, ctx)
  } else {
    await pintarDatos(contenido, empresa)
  }
}
