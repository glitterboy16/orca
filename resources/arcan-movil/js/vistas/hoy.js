// "Hoy": WhatsApp on the computer, the daily review, new messages and what is pending, across vaults.
import { invocar } from '../api.js'
import { anadir, conBoton, CONEXION, h, haceTiempo, hora, nombreDia, plural } from '../dom.js'
import { ICONOS } from '../iconos.js'
import { logotipo } from '../logotipo.js'
import { abrirCuenta } from './cuenta.js'
import { filaTarea } from './tareas.js'

const HORAS_AVISO = 20
const MAX_PENDIENTES = 5

function saludo() {
  const horaDelDia = new Date().getHours()
  return horaDelDia < 6 || horaDelDia >= 21
    ? 'Buenas noches'
    : horaDelDia < 14
      ? 'Buenos días'
      : 'Buenas tardes'
}

function hoyLargo() {
  return new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })
}

/** One line of what the message was, as WhatsApp shows it in the chat list. */
export function vistaPrevia(m) {
  const quien = m.deMi ? 'Tú: ' : m.autor ? `${m.autor}: ` : ''
  const cuerpo =
    m.texto ||
    { imagen: 'Foto', audio: 'Nota de voz', archivo: 'Archivo', otro: 'Mensaje' }[m.tipo] ||
    'Mensaje'
  return quien + cuerpo
}

function tarjetaWhatsapp(estado, ctx) {
  const { conexion, repaso } = estado
  const conectado = conexion === 'conectado'
  const sinCaptura =
    estado.ultimaCapturaTs && Date.now() - estado.ultimaCapturaTs > HORAS_AVISO * 3_600_000
  const clase = conectado
    ? 'pastilla activa'
    : conexion === 'cargando'
      ? 'pastilla'
      : 'pastilla alerta'
  const boton = h(
    'button',
    {
      class: repaso.enCurso ? 'boton principal ancho ocupado' : 'boton principal ancho',
      type: 'button',
      disabled: !conectado && !repaso.enCurso,
      onClick: () =>
        conBoton(boton, async () => {
          await invocar('whatsapp.repasar')
          ctx.repintar()
        })
    },
    repaso.enCurso ? 'Repasando…' : 'Hacer el repaso ahora'
  )
  if (repaso.enCurso || estado.sincronizando) {
    ctx.pronto(3_000)
  }
  return h(
    'section',
    { class: 'tarjeta' },
    h(
      'div',
      { class: 'tarjeta-cabecera' },
      h('h2', null, 'WhatsApp'),
      h('span', { class: clase }, CONEXION[conexion] ?? conexion)
    ),
    h(
      'p',
      { class: 'texto-2 pequeno' },
      `Último mensaje guardado ${haceTiempo(estado.ultimoMensajeTs)}.`
    ),
    sinCaptura &&
      h(
        'p',
        { class: 'pequeno', role: 'alert' },
        `Lleva más de ${HORAS_AVISO} h sin leer WhatsApp: los mensajes temporales se pueden perder.`
      ),
    estado.sincronizando &&
      h(
        'p',
        { class: 'pequeno texto-2' },
        `Trayendo historial: ${estado.sincronizando.hechos} de ${estado.sincronizando.total} chats.`
      ),
    h('hr', { class: 'raya' }),
    h(
      'div',
      { class: 'tarjeta-cabecera' },
      h('h2', null, 'Repaso diario'),
      h('span', { class: 'fila-lado' }, haceTiempo(repaso.ultimoTs))
    ),
    h(
      'p',
      { class: 'texto-2 pequeno' },
      repaso.resultado || 'Todavía no se ha hecho ningún repaso.'
    ),
    h('p', null, boton),
    !conectado &&
      !repaso.enCurso &&
      h(
        'p',
        { class: 'tenue pequeno' },
        'Para repasar, WhatsApp tiene que estar conectado en el ordenador.'
      )
  )
}

function filaNuevos({ empresa, nuevos, ultimo }) {
  return h(
    'li',
    null,
    h(
      'a',
      { class: 'fila', href: `#/empresa/${encodeURIComponent(empresa.id)}/mensajes` },
      h('span', { class: 'punto' }),
      h(
        'div',
        { class: 'fila-cuerpo' },
        h('div', { class: 'fila-titulo' }, h('span', null, empresa.nombre)),
        h('div', { class: 'fila-sub' }, vistaPrevia(ultimo))
      ),
      h(
        'div',
        { class: 'fila-lado' },
        nombreDia(ultimo.ts) === 'Hoy' ? hora(ultimo.ts) : nombreDia(ultimo.ts),
        h('div', { class: 'tenue' }, plural(nuevos, 'nuevo', 'nuevos'))
      )
    )
  )
}

export async function vistaHoy(el, _partes, ctx) {
  const [estado, bovedas] = await Promise.all([
    invocar('whatsapp.estado'),
    invocar('bovedas.listar')
  ])
  const detalles = await Promise.all(
    bovedas.map(async (b) => {
      const [empresas, nuevos, pendientes] = await Promise.all([
        b.conMensajesNuevos ? invocar('empresas.listar', { bovedaId: b.id }) : [],
        b.conMensajesNuevos ? invocar('whatsapp.nuevosBoveda', { bovedaId: b.id }) : [],
        b.tareasPendientes ? invocar('tareas.pendientesBoveda', { bovedaId: b.id }) : []
      ])
      const porId = new Map(empresas.map((e) => [e.id, e]))
      return {
        nuevos: nuevos
          .filter((n) => porId.has(n.empresaId))
          .map((n) => ({ ...n, empresa: porId.get(n.empresaId) })),
        pendientes
      }
    })
  )
  const nuevos = detalles.flatMap((d) => d.nuevos).sort((a, b) => b.ultimo.ts - a.ultimo.ts)
  const pendientes = detalles.flatMap((d) => d.pendientes).sort((a, b) => b.creada - a.creada)

  anadir(
    el,
    h(
      'header',
      { class: 'cabecera' },
      logotipo(),
      h('button', {
        class: 'icono-boton',
        type: 'button',
        'aria-label': 'Tu acceso',
        html: ICONOS.cuenta,
        onClick: () => abrirCuenta()
      })
    ),
    h(
      'div',
      { class: 'titulo-grande' },
      h('p', { class: 'etiqueta' }, hoyLargo()),
      h('h1', null, saludo())
    ),
    tarjetaWhatsapp(estado, ctx),
    h('div', { class: 'seccion' }, h('h2', { class: 'etiqueta' }, 'Mensajes nuevos')),
    nuevos.length
      ? h('ul', { class: 'lista' }, nuevos.map(filaNuevos))
      : h('p', { class: 'vacio lista' }, 'Nada nuevo desde la última vez que miraste.'),
    h(
      'div',
      { class: 'seccion' },
      h('h2', { class: 'etiqueta' }, 'Pendiente'),
      pendientes.length > MAX_PENDIENTES &&
        h('a', { href: '#/tareas' }, `Ver las ${pendientes.length}`)
    ),
    pendientes.length
      ? h(
          'ul',
          { class: 'lista' },
          pendientes
            .slice(0, MAX_PENDIENTES)
            .map((t) => h('li', null, filaTarea(t, ctx, { conEmpresa: true })))
        )
      : h('p', { class: 'vacio lista' }, 'Nada pendiente. Pulsa + para anotar tareas.')
  )
}
