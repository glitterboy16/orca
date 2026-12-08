// Quick capture: pick a company and write several tasks at once, one per line.
import { invocar } from '../api.js'
import { abrirHoja, avisar, conBoton, h, normalizar, plural } from '../dom.js'

const CLAVE_RECIENTES = 'arcan-recientes'
const VISIBLES = 30

function recientes() {
  try {
    const lista = JSON.parse(localStorage.getItem(CLAVE_RECIENTES) ?? '[]')
    return Array.isArray(lista) ? lista.filter((id) => typeof id === 'string') : []
  } catch {
    return []
  }
}

function recordar(id) {
  try {
    localStorage.setItem(
      CLAVE_RECIENTES,
      JSON.stringify([id, ...recientes().filter((r) => r !== id)].slice(0, 8))
    )
  } catch {
    // Without storage the list just is not reordered.
  }
}

export async function abrirAnotar(empresaId, alTerminar) {
  let empresas
  try {
    const bovedas = await invocar('bovedas.listar')
    empresas = (
      await Promise.all(bovedas.map((b) => invocar('empresas.listar', { bovedaId: b.id })))
    ).flat()
  } catch (error) {
    avisar(error.message, { error: true })
    return
  }
  if (!empresas.length) {
    avisar('Crea primero alguna empresa en Arcan, en el ordenador.')
    return
  }
  const orden = recientes()
  const rango = (e) => (e.id === empresaId ? -1 : orden.includes(e.id) ? orden.indexOf(e.id) : 99)
  empresas.sort((a, b) => rango(a) - rango(b) || a.nombre.localeCompare(b.nombre, 'es'))
  let elegida = empresas.find((e) => e.id === empresaId) ?? (orden.length ? empresas[0] : null)

  const opciones = h('ul', { class: 'lista opciones', role: 'listbox', 'aria-label': 'Empresa' })
  const buscar = h('input', {
    class: 'entrada',
    type: 'search',
    placeholder: 'Buscar empresa',
    autocomplete: 'off',
    'aria-label': 'Buscar empresa',
    onInput: () => pintarOpciones()
  })
  const texto = h('textarea', {
    class: 'entrada',
    placeholder: 'Una tarea por línea',
    'aria-label': 'Tareas',
    onInput: () => actualizarBoton()
  })
  const boton = h('button', { class: 'boton principal ancho', type: 'submit' })

  const lineas = () =>
    texto.value
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
  function actualizarBoton() {
    const n = lineas().length
    boton.disabled = !elegida || n === 0
    boton.textContent = !elegida
      ? 'Elige una empresa'
      : n > 1
        ? `Añadir ${n} tareas a ${elegida.nombre}`
        : `Añadir a ${elegida.nombre}`
  }
  function pintarOpciones() {
    const palabras = normalizar(buscar.value).split(/\s+/).filter(Boolean)
    const visibles = empresas
      .filter((e) =>
        palabras.every((p) => normalizar(`${e.nombre} ${e.duenoNombre ?? ''}`).includes(p))
      )
      .slice(0, VISIBLES)
    opciones.replaceChildren(
      ...visibles.map((e) =>
        h(
          'li',
          null,
          h(
            'button',
            {
              class: 'fila',
              type: 'button',
              role: 'option',
              'aria-pressed': String(e.id === elegida?.id),
              'aria-selected': String(e.id === elegida?.id),
              onClick: () => {
                elegida = e
                pintarOpciones()
                actualizarBoton()
              }
            },
            h(
              'div',
              { class: 'fila-cuerpo' },
              h('div', { class: 'fila-titulo' }, h('span', null, e.nombre)),
              e.duenoNombre && h('div', { class: 'fila-sub' }, e.duenoNombre)
            )
          )
        )
      )
    )
  }

  const cerrar = abrirHoja(
    h('h2', null, 'Anotar tareas'),
    h(
      'form',
      {
        onSubmit: (e) => {
          e.preventDefault()
          const tareas = lineas()
          if (!elegida || !tareas.length) {
            return
          }
          void conBoton(boton, async () => {
            for (const tarea of tareas) {
              await invocar('tareas.crear', { empresaId: elegida.id, texto: tarea.slice(0, 2000) })
            }
            recordar(elegida.id)
            cerrar()
            avisar(
              `${plural(tareas.length, 'tarea añadida', 'tareas añadidas')} a ${elegida.nombre}.`
            )
            alTerminar()
          })
        }
      },
      h('label', { class: 'campo' }, h('span', null, 'Empresa'), buscar),
      opciones,
      h('label', { class: 'campo' }, h('span', null, 'Tareas'), texto),
      boton
    )
  )
  pintarOpciones()
  actualizarBoton()
  setTimeout(() => (elegida ? texto : buscar).focus(), 300)
}
