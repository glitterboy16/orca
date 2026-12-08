// "Tu acceso": the devices that open Arcan with Face ID, turning it on here, and signing out.
import { api } from '../api.js'
import { abrirHoja, avisar, conBoton, fechaCorta, h } from '../dom.js'
import {
  activarLlave,
  hayLlaves,
  llaveRecordada,
  NOMBRE,
  prepararAlta,
  recordarLlave
} from '../faceid.js'

async function activar(boton, alActivar) {
  boton.classList.add('ocupado')
  try {
    const llaves = await activarLlave()
    recordarLlave(true)
    avisar(`${NOMBRE} activado. La próxima vez, pulsa «Entrar con ${NOMBRE}».`, { ms: 6000 })
    alActivar(llaves)
  } catch (error) {
    if (error.yaEstaba) {
      recordarLlave(true)
      avisar(error.message)
    } else if (!error.cancelado) {
      avisar(error.message, { error: true, ms: 6000 })
    }
  } finally {
    boton.classList.remove('ocupado')
  }
}

function listaLlaves(llaves, repintar) {
  if (!llaves.length) {
    return h(
      'p',
      { class: 'tenue' },
      `Ningún dispositivo todavía. Con ${NOMBRE} se entra sin escribir la contraseña.`
    )
  }
  return h(
    'ul',
    { class: 'lista' },
    llaves.map((llave) => {
      const quitar = h(
        'button',
        {
          class: 'boton plano peligro',
          type: 'button',
          onClick: () => {
            if (quitar.dataset.seguro !== '1') {
              quitar.dataset.seguro = '1'
              quitar.textContent = '¿Quitar?'
              return
            }
            void conBoton(quitar, async () => {
              repintar(await api.quitarLlave(llave.id))
              prepararAlta()
            })
          }
        },
        'Quitar'
      )
      return h(
        'li',
        null,
        h(
          'div',
          { class: 'fila' },
          h(
            'div',
            { class: 'fila-cuerpo' },
            h('div', { class: 'fila-titulo' }, h('span', null, llave.nombre)),
            h(
              'div',
              { class: 'fila-sub' },
              `Desde el ${fechaCorta(llave.creada)}`,
              llave.usada ? ` · usado el ${fechaCorta(llave.usada)}` : ' · sin usar'
            )
          ),
          quitar
        )
      )
    })
  )
}

export async function abrirCuenta() {
  const zona = h('div', null, h('p', { class: 'tenue' }, 'Leyendo…'))
  const activarAqui =
    hayLlaves() &&
    h(
      'button',
      {
        class: 'boton ancho',
        type: 'button',
        onClick: () => activar(activarAqui, (llaves) => repintar(llaves))
      },
      `Activar ${NOMBRE} en este dispositivo`
    )
  const salir = h(
    'button',
    {
      class: 'boton ancho peligro',
      type: 'button',
      onClick: () =>
        conBoton(salir, async () => {
          await api.salir()
          location.reload()
        })
    },
    'Salir'
  )
  function repintar(llaves) {
    zona.replaceChildren(listaLlaves(llaves, repintar))
  }
  abrirHoja(
    h('h2', null, 'Tu acceso'),
    h('p', { class: 'etiqueta' }, NOMBRE),
    h('div', { class: 'seccion' }),
    zona,
    h('div', { class: 'acciones' }, activarAqui, salir)
  )
  prepararAlta()
  try {
    repintar(await api.llaves())
  } catch (error) {
    zona.replaceChildren(h('p', { class: 'tenue' }, error.message))
  }
}

/** After signing in with the password, offers Face ID once on devices that can use it. */
export function ofrecerFaceId() {
  if (!hayLlaves() || llaveRecordada()) {
    return
  }
  prepararAlta()
  const ahoraNo = h(
    'button',
    { class: 'boton plano ancho', type: 'button', onClick: () => cerrar() },
    'Ahora no'
  )
  const si = h(
    'button',
    {
      class: 'boton principal ancho',
      type: 'button',
      onClick: () => activar(si, () => cerrar())
    },
    `Activar ${NOMBRE}`
  )
  const cerrar = abrirHoja(
    h('h2', null, `¿Entrar con ${NOMBRE}?`),
    h(
      'p',
      { class: 'texto-2' },
      `La próxima vez entras con ${NOMBRE}, sin escribir la contraseña. La llave se queda en este dispositivo.`
    ),
    h('div', { class: 'acciones' }, si, ahoraNo)
  )
}
