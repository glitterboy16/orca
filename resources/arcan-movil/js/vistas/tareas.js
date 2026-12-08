// "Tareas": everything pending, by vault and company. Ticking one off can be undone for a few seconds.
import { invocar } from '../api.js'
import { anadir, avisar, conBoton, fechaCorta, h, plural } from '../dom.js'
import { ICONOS } from '../iconos.js'

async function marcar(tarea, hecha, ctx) {
  await invocar('tareas.marcar', { id: tarea.id, hecha })
  ctx.repintar()
}

/** A task row with its tick box; `conEmpresa` adds the company for lists that mix several. */
export function filaTarea(tarea, ctx, { conEmpresa = false, conBorrar = false } = {}) {
  const casilla = h('button', {
    class: 'casilla',
    type: 'button',
    role: 'checkbox',
    'aria-checked': String(tarea.hecha),
    'aria-label': tarea.hecha ? 'Marcar como pendiente' : 'Marcar como hecha',
    html: tarea.hecha ? ICONOS.check : '',
    onClick: () =>
      conBoton(casilla, async () => {
        casilla.setAttribute('aria-checked', String(!tarea.hecha))
        casilla.innerHTML = tarea.hecha ? '' : ICONOS.check
        await marcar(tarea, !tarea.hecha, ctx)
        if (!tarea.hecha) {
          avisar('Hecha.', {
            accion: { texto: 'Deshacer', alPulsar: () => void marcar(tarea, false, ctx) },
            ms: 5000
          })
        }
      })
  })
  const borrar =
    conBorrar &&
    h(
      'button',
      {
        class: 'boton plano peligro pequeno',
        type: 'button',
        onClick: () => {
          if (borrar.dataset.seguro !== '1') {
            borrar.dataset.seguro = '1'
            borrar.textContent = '¿Borrar?'
            setTimeout(() => {
              borrar.dataset.seguro = ''
              borrar.textContent = 'Borrar'
            }, 4000)
            return
          }
          void conBoton(borrar, async () => {
            await invocar('tareas.borrar', { id: tarea.id })
            ctx.repintar()
          })
        }
      },
      'Borrar'
    )
  return h(
    'div',
    { class: tarea.hecha ? 'fila-tarea hecha' : 'fila-tarea' },
    casilla,
    h(
      'div',
      { class: 'texto-tarea' },
      tarea.texto,
      h(
        'div',
        { class: 'fila-sub' },
        conEmpresa && tarea.empresaNombre
          ? h(
              'a',
              { href: `#/empresa/${encodeURIComponent(tarea.empresaId)}/tareas` },
              tarea.empresaNombre
            )
          : null,
        conEmpresa && tarea.empresaNombre ? ' · ' : '',
        `Anotada el ${fechaCorta(tarea.creada)}`
      )
    ),
    borrar
  )
}

function porEmpresa(tareas) {
  const grupos = new Map()
  for (const tarea of tareas) {
    const grupo = grupos.get(tarea.empresaId) ?? { nombre: tarea.empresaNombre, tareas: [] }
    grupo.tareas.push(tarea)
    grupos.set(tarea.empresaId, grupo)
  }
  return [...grupos].sort(([, a], [, b]) => a.nombre.localeCompare(b.nombre, 'es'))
}

export async function vistaTareas(el, _partes, ctx) {
  const bovedas = await invocar('bovedas.listar')
  const listas = await Promise.all(
    bovedas.map(async (boveda) => ({
      boveda,
      tareas: boveda.tareasPendientes
        ? await invocar('tareas.pendientesBoveda', { bovedaId: boveda.id })
        : []
    }))
  )
  const total = listas.reduce((n, l) => n + l.tareas.length, 0)
  anadir(
    el,
    h(
      'div',
      { class: 'titulo-grande' },
      h('p', { class: 'etiqueta' }, 'Pendiente'),
      h('h1', null, 'Tareas'),
      h('p', null, total ? `${plural(total, 'tarea', 'tareas')} por hacer` : 'Todo al día')
    )
  )
  if (!total) {
    anadir(el, h('p', { class: 'vacio lista' }, 'Nada pendiente. Pulsa + para anotar tareas.'))
    return
  }
  for (const { boveda, tareas } of listas) {
    if (!tareas.length) {
      continue
    }
    if (bovedas.length > 1) {
      anadir(el, h('div', { class: 'seccion' }, h('h2', { class: 'etiqueta' }, boveda.nombre)))
    }
    for (const [empresaId, grupo] of porEmpresa(tareas)) {
      anadir(
        el,
        h(
          'div',
          { class: 'seccion' },
          h(
            'a',
            { href: `#/empresa/${encodeURIComponent(empresaId)}/tareas`, class: 'texto-2' },
            grupo.nombre
          ),
          h('span', { class: 'fila-lado' }, String(grupo.tareas.length))
        ),
        h(
          'ul',
          { class: 'lista' },
          grupo.tareas.map((t) => h('li', null, filaTarea(t, ctx)))
        )
      )
    }
  }
}
