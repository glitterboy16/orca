// "Empresas": one vault's companies grouped by type, searchable by company or owner.
import { invocar } from '../api.js'
import { anadir, ESTADOS, GRUPOS, h, normalizar, plural } from '../dom.js'
import { ICONOS } from '../iconos.js'

const CLAVE_BOVEDA = 'arcan-boveda'
let busqueda = ''

function bovedaGuardada() {
  try {
    return localStorage.getItem(CLAVE_BOVEDA)
  } catch {
    return null
  }
}

function guardarBoveda(id) {
  try {
    localStorage.setItem(CLAVE_BOVEDA, id)
  } catch {
    // Without storage the first vault opens next time.
  }
}

function filaEmpresa(empresa) {
  const sub = [empresa.duenoNombre, ESTADOS[empresa.estado]].filter(Boolean).join(' · ')
  return h(
    'li',
    null,
    h(
      'a',
      { class: 'fila', href: `#/empresa/${encodeURIComponent(empresa.id)}` },
      h(
        'div',
        { class: 'fila-cuerpo' },
        h(
          'div',
          { class: 'fila-titulo' },
          h('span', null, empresa.nombre),
          empresa.mensajesNuevos && h('span', { class: 'punto', title: 'Mensajes nuevos' })
        ),
        h('div', { class: 'fila-sub' }, sub)
      ),
      h('span', { html: ICONOS.chevron })
    )
  )
}

function pintarLista(contenedor, empresas) {
  const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean)
  const visibles = empresas.filter((e) => {
    const texto = normalizar(`${e.nombre} ${e.duenoNombre ?? ''}`)
    return palabras.every((p) => texto.includes(p))
  })
  if (!visibles.length) {
    contenedor.replaceChildren(
      h(
        'p',
        { class: 'vacio lista' },
        empresas.length ? 'Ninguna empresa coincide.' : 'Esta bóveda no tiene empresas todavía.'
      )
    )
    return
  }
  const grupos = ['bar', 'bazar', 'otro']
    .map((tipo) => [tipo, visibles.filter((e) => e.tipo === tipo)])
    .filter(([, lista]) => lista.length)
  contenedor.replaceChildren(
    ...grupos.flatMap(([tipo, lista]) => [
      h(
        'div',
        { class: 'seccion' },
        h('h2', { class: 'etiqueta' }, GRUPOS[tipo]),
        h('span', { class: 'fila-lado' }, String(lista.length))
      ),
      h(
        'ul',
        { class: 'lista' },
        lista
          .slice()
          .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
          .map(filaEmpresa)
      )
    ])
  )
}

export async function vistaEmpresas(el, [bovedaId]) {
  const bovedas = await invocar('bovedas.listar')
  if (!bovedas.length) {
    anadir(
      el,
      h('div', { class: 'titulo-grande' }, h('h1', null, 'Empresas')),
      h('p', { class: 'vacio lista' }, 'Crea una bóveda y sus empresas en Arcan, en el ordenador.')
    )
    return
  }
  const elegida = bovedas.find((b) => b.id === (bovedaId ?? bovedaGuardada())) ?? bovedas[0]
  guardarBoveda(elegida.id)
  const empresas = await invocar('empresas.listar', { bovedaId: elegida.id })
  const lista = h('div')
  const buscador = h('input', {
    class: 'entrada',
    type: 'search',
    placeholder: 'Buscar empresa o dueño',
    value: busqueda,
    autocomplete: 'off',
    enterkeyhint: 'search',
    'aria-label': 'Buscar empresa o dueño',
    onInput: (e) => {
      busqueda = e.target.value
      pintarLista(lista, empresas)
    }
  })
  anadir(
    el,
    h(
      'div',
      { class: 'titulo-grande' },
      h('p', { class: 'etiqueta' }, 'Bóveda'),
      h('h1', null, elegida.nombre),
      h(
        'p',
        null,
        plural(empresas.length, 'empresa', 'empresas'),
        elegida.conMensajesNuevos ? ` · ${elegida.conMensajesNuevos} con mensajes nuevos` : ''
      )
    ),
    bovedas.length > 1 &&
      h(
        'div',
        { class: 'chips', role: 'group', 'aria-label': 'Bóvedas' },
        bovedas.map((b) =>
          h(
            'button',
            {
              class: 'chip',
              type: 'button',
              'aria-pressed': String(b.id === elegida.id),
              onClick: () => {
                location.hash = `#/empresas/${encodeURIComponent(b.id)}`
              }
            },
            b.nombre
          )
        )
      ),
    h('div', { class: 'buscador' }, buscador),
    lista
  )
  pintarLista(lista, empresas)
}
