// Small DOM and text helpers shared by every screen.

/** `h('div', { class, onClick }, ...children)`. `html` is only for the trusted icon strings in iconos.js. */
export function h(etiqueta, atributos, ...hijos) {
  const el = document.createElement(etiqueta)
  for (const [clave, valor] of Object.entries(atributos ?? {})) {
    if (valor === null || valor === undefined || valor === false) {
      continue
    }
    if (clave.startsWith('on') && typeof valor === 'function') {
      el.addEventListener(clave.slice(2).toLowerCase(), valor)
    } else if (clave === 'class') {
      el.className = valor
    } else if (clave === 'html') {
      el.innerHTML = valor
    } else {
      el.setAttribute(clave, valor === true ? '' : String(valor))
    }
  }
  for (const hijo of hijos.flat(Infinity)) {
    if (hijo !== null && hijo !== undefined && hijo !== false) {
      el.append(hijo instanceof Node ? hijo : String(hijo))
    }
  }
  return el
}

/** `el.append` that flattens arrays and skips false, null and undefined, like `h` does. */
export function anadir(el, ...hijos) {
  el.append(...hijos.flat(Infinity).filter((x) => x !== null && x !== undefined && x !== false))
}

/** Lowercase without accents, for searching. */
export const normalizar = (texto) =>
  String(texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()

const MINUTO = 60_000
const DIA = 24 * 60 * MINUTO
const inicioDelDia = (ts) => new Date(ts).setHours(0, 0, 0, 0)

export function hora(ts) {
  return new Date(ts).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
}

export function fechaCorta(ts) {
  const fecha = new Date(ts)
  const otroAno = fecha.getFullYear() !== new Date().getFullYear()
  return fecha.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
    ...(otroAno ? { year: 'numeric' } : {})
  })
}

export function nombreDia(ts) {
  const dias = Math.round((inicioDelDia(Date.now()) - inicioDelDia(ts)) / DIA)
  if (dias === 0) {
    return 'Hoy'
  }
  if (dias === 1) {
    return 'Ayer'
  }
  if (dias < 7) {
    const dia = new Date(ts).toLocaleDateString('es-ES', { weekday: 'long' })
    return dia.charAt(0).toUpperCase() + dia.slice(1)
  }
  return fechaCorta(ts)
}

export function haceTiempo(ts) {
  if (!ts) {
    return 'nunca'
  }
  const pasado = Date.now() - ts
  if (pasado < MINUTO) {
    return 'ahora mismo'
  }
  if (pasado < 60 * MINUTO) {
    return `hace ${Math.round(pasado / MINUTO)} min`
  }
  if (inicioDelDia(ts) === inicioDelDia(Date.now())) {
    return `hoy a las ${hora(ts)}`
  }
  if (nombreDia(ts) === 'Ayer') {
    return `ayer a las ${hora(ts)}`
  }
  return `el ${fechaCorta(ts)}`
}

export const TIPOS = { bar: 'Bar', bazar: 'Bazar', otro: 'Otro' }
export const GRUPOS = { bar: 'Bares', bazar: 'Bazares', otro: 'Otros' }
export const ESTADOS = { sin_empezar: 'Sin empezar', en_curso: 'En curso', publicado: 'Publicado' }
export const CONEXION = {
  apagado: 'Sin conectar',
  cargando: 'Cargando',
  qr: 'Falta vincular',
  conectado: 'Conectado',
  error: 'Con problemas'
}

export function plural(n, uno, varios) {
  return `${n} ${n === 1 ? uno : varios}`
}

/** A short notice at the top; `accion` adds a button such as "Deshacer". */
export function avisar(texto, { error = false, ms = 3500, accion = null } = {}) {
  const contenedor = document.getElementById('avisos')
  const aviso = h(
    'div',
    { class: error ? 'aviso error' : 'aviso' },
    h('span', null, texto),
    accion &&
      h(
        'button',
        {
          type: 'button',
          onClick: () => {
            aviso.remove()
            accion.alPulsar()
          }
        },
        accion.texto
      )
  )
  contenedor.append(aviso)
  setTimeout(() => aviso.remove(), ms)
}

let hojaAbierta = null

export const hayHojaAbierta = () => hojaAbierta !== null

/** Opens a bottom sheet; returns the function that closes it. */
export function abrirHoja(...contenido) {
  hojaAbierta?.()
  const velo = h('div', { class: 'velo' })
  const hoja = h('div', { class: 'hoja', role: 'dialog', 'aria-modal': 'true' }, ...contenido)
  const alTeclado = (e) => e.key === 'Escape' && cerrar()
  function cerrar() {
    velo.remove()
    hoja.remove()
    document.removeEventListener('keydown', alTeclado)
    if (hojaAbierta === cerrar) {
      hojaAbierta = null
    }
  }
  velo.addEventListener('click', cerrar)
  document.addEventListener('keydown', alTeclado)
  document.body.append(velo, hoja)
  hojaAbierta = cerrar
  return cerrar
}

/** Runs `accion` with the button showing it is busy; errors become a notice. */
export async function conBoton(boton, accion) {
  boton.classList.add('ocupado')
  try {
    return await accion()
  } catch (error) {
    avisar(error.message, { error: true, ms: 6000 })
    return undefined
  } finally {
    boton.classList.remove('ocupado')
  }
}
