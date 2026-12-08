// Sign-in: Face ID first when this device already uses it, the admin password otherwise.
import { api } from './api.js'
import { avisar, h } from './dom.js'
import { entrarConLlave, hayLlaves, llaveRecordada, NOMBRE, prepararEntrada } from './faceid.js'
import { ICONOS } from './iconos.js'
import { logotipo } from './logotipo.js'

export function pintarEntrada(raiz, sesion, alEntrar) {
  const conLlave = hayLlaves()
  const primeroLlave = llaveRecordada()
  const error = h('p', { class: 'pequeno', role: 'alert', hidden: true })
  const mostrarError = (texto) => {
    error.textContent = texto
    error.hidden = !texto
  }

  const usuario = h('input', {
    class: 'entrada',
    name: 'username',
    autocomplete: 'username',
    autocapitalize: 'none',
    spellcheck: 'false',
    required: true
  })
  const clave = h('input', {
    class: 'entrada',
    type: 'password',
    name: 'password',
    autocomplete: 'current-password',
    required: true
  })
  const botonEntrar = h(
    'button',
    { class: primeroLlave ? 'boton ancho' : 'boton principal ancho', type: 'submit' },
    'Entrar'
  )
  const formulario = h(
    'form',
    {
      hidden: primeroLlave,
      onSubmit: async (e) => {
        e.preventDefault()
        mostrarError('')
        botonEntrar.classList.add('ocupado')
        try {
          await api.entrar(usuario.value, clave.value)
          clave.value = ''
          alEntrar({ conContrasena: true })
        } catch (err) {
          mostrarError(err.message)
        } finally {
          botonEntrar.classList.remove('ocupado')
        }
      }
    },
    h('label', { class: 'campo' }, h('span', null, 'Usuario'), usuario),
    h('label', { class: 'campo' }, h('span', null, 'Contraseña'), clave),
    botonEntrar
  )

  const botonLlave = h('button', {
    class: primeroLlave ? 'boton principal ancho' : 'boton ancho',
    type: 'button',
    html: ICONOS.faceid,
    onClick: async () => {
      mostrarError('')
      botonLlave.classList.add('ocupado')
      try {
        await entrarConLlave()
        alEntrar({ conContrasena: false })
      } catch (err) {
        if (!err.cancelado) {
          mostrarError(err.message)
        }
      } finally {
        botonLlave.classList.remove('ocupado')
      }
    }
  })
  botonLlave.append(`Entrar con ${NOMBRE}`)

  const verFormulario = h(
    'button',
    {
      class: 'boton plano ancho',
      type: 'button',
      onClick: () => {
        formulario.hidden = false
        verFormulario.hidden = true
        usuario.focus()
      }
    },
    'Entrar con usuario y contraseña'
  )

  const sinConfigurar = !sesion.configurado
  raiz.replaceChildren(
    h(
      'div',
      { class: 'entrar' },
      logotipo(),
      h('h1', null, 'Tus clientes, mensajes y tareas, desde el móvil.'),
      sinConfigurar
        ? h(
            'div',
            { class: 'tarjeta' },
            h('h2', null, 'Falta poner el acceso'),
            h(
              'p',
              { class: 'texto-2' },
              'En Arcan, en el ordenador: Ajustes → Acceso desde el móvil. Pon un usuario y una contraseña y vuelve aquí.'
            )
          )
        : [
            sesion.bloqueadaMinutos > 0 &&
              h(
                'p',
                { class: 'pequeno texto-2' },
                `La contraseña está bloqueada ${sesion.bloqueadaMinutos} min por demasiados intentos. ${NOMBRE} sigue funcionando.`
              ),
            primeroLlave
              ? [botonLlave, verFormulario, formulario]
              : [
                  formulario,
                  conLlave && h('p', { class: 'separador' }, 'o'),
                  conLlave && botonLlave
                ],
            error
          ]
    )
  )
  if (conLlave && !sinConfigurar) {
    prepararEntrada()
  }
  if (!primeroLlave && !sinConfigurar) {
    setTimeout(() => usuario.focus(), 50)
  }
}

export function avisarSesionCerrada() {
  avisar('La sesión se ha cerrado. Entra otra vez.')
}
