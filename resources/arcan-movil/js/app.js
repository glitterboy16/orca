// Arcan on the phone: sign-in, the tab bar and a hash router (#/hoy, #/empresas, #/empresa/<id>/<tab>,
// #/tareas). Views paint into a detached node and swap in at once, so a refresh never flashes.
import { api, cuandoSeCierreLaSesion } from './api.js'
import { h, hayHojaAbierta } from './dom.js'
import { avisarSesionCerrada, pintarEntrada } from './entrada.js'
import { ICONOS } from './iconos.js'
import { logotipo } from './logotipo.js'
import { abrirAnotar } from './vistas/anotar.js'
import { ofrecerFaceId } from './vistas/cuenta.js'
import { vistaEmpresas } from './vistas/empresas.js'
import { vistaFicha } from './vistas/ficha.js'
import { vistaHoy } from './vistas/hoy.js'
import { vistaTareas } from './vistas/tareas.js'

const raiz = document.getElementById('app')
const REFRESCO = 25_000
const RUTAS = { hoy: vistaHoy, empresas: vistaEmpresas, empresa: vistaFicha, tareas: vistaTareas }

let enApp = false
let turno = 0
let pronto = 0

function rutaActual() {
  const partes = location.hash
    .replace(/^#\/?/, '')
    .split('/')
    .filter(Boolean)
    .map((p) => decodeURIComponent(p))
  const nombre = Object.hasOwn(RUTAS, partes[0] ?? '') ? partes[0] : 'hoy'
  return { nombre, partes: partes.slice(1) }
}

function enlace(nombre, texto) {
  const a = h('a', { href: `#/${nombre}`, 'data-seccion': nombre, html: ICONOS[nombre] })
  a.append(texto)
  return a
}

function pintarMarco() {
  raiz.replaceChildren(
    h('main', { class: 'marco', id: 'vista' }),
    h(
      'nav',
      { class: 'barra-app', 'aria-label': 'Secciones' },
      enlace('hoy', 'Hoy'),
      enlace('empresas', 'Empresas'),
      enlace('tareas', 'Tareas')
    ),
    h('button', {
      class: 'fab',
      type: 'button',
      'aria-label': 'Anotar tareas',
      html: ICONOS.mas,
      onClick: () => {
        const { nombre, partes } = rutaActual()
        void abrirAnotar(nombre === 'empresa' ? partes[0] : null, () => pintar(true))
      }
    })
  )
}

function errorDeCarga(error) {
  return h(
    'div',
    { class: 'tarjeta' },
    h('h2', null, 'No he podido cargar esto'),
    h('p', { class: 'texto-2' }, error.message),
    h(
      'p',
      null,
      h('button', { class: 'boton', type: 'button', onClick: () => pintar() }, 'Reintentar')
    )
  )
}

async function pintar(refrescando = false) {
  const contenedor = document.getElementById('vista')
  if (!enApp || !contenedor) {
    return
  }
  const { nombre, partes } = rutaActual()
  const seccion = nombre === 'empresa' ? 'empresas' : nombre
  for (const a of document.querySelectorAll('.barra-app a')) {
    if (a.dataset.seccion === seccion) {
      a.setAttribute('aria-current', 'page')
    } else {
      a.removeAttribute('aria-current')
    }
  }
  const mio = ++turno
  clearTimeout(pronto)
  const despues = []
  const ctx = {
    refrescando,
    repintar: () => pintar(true),
    /** Repaints this screen in `ms`, for work still running on the computer. */
    pronto: (ms) => {
      clearTimeout(pronto)
      pronto = setTimeout(() => pintar(true), ms)
    },
    despues: (fn) => despues.push(fn)
  }
  const espera = refrescando
    ? 0
    : setTimeout(() => contenedor.replaceChildren(h('p', { class: 'vacio' }, 'Cargando…')), 250)
  const nuevo = h('div')
  try {
    await RUTAS[nombre](nuevo, partes, ctx)
  } catch (error) {
    if (refrescando || mio !== turno) {
      clearTimeout(espera)
      return
    }
    nuevo.replaceChildren(errorDeCarga(error))
  }
  clearTimeout(espera)
  if (mio !== turno) {
    return
  }
  contenedor.replaceChildren(...nuevo.childNodes)
  if (!refrescando) {
    window.scrollTo(0, 0)
  }
  for (const fn of despues) {
    fn()
  }
}

function pintarSinConexion(error) {
  enApp = false
  raiz.replaceChildren(
    h(
      'div',
      { class: 'entrar' },
      logotipo(),
      h('h1', null, error.message),
      h(
        'button',
        { class: 'boton principal ancho', type: 'button', onClick: arrancar },
        'Reintentar'
      )
    )
  )
}

function mostrarEntrada(sesion) {
  enApp = false
  pintarEntrada(raiz, sesion, ({ conContrasena }) => {
    entrarEnApp()
    if (conContrasena) {
      ofrecerFaceId()
    }
  })
}

function entrarEnApp() {
  enApp = true
  pintarMarco()
  void pintar()
}

async function arrancar() {
  let sesion
  try {
    sesion = await api.sesion()
  } catch (error) {
    pintarSinConexion(error)
    return
  }
  if (sesion.conSesion) {
    entrarEnApp()
  } else {
    mostrarEntrada(sesion)
  }
}

cuandoSeCierreLaSesion(() => {
  if (!enApp) {
    return
  }
  enApp = false
  avisarSesionCerrada()
  void arrancar()
})

const escribiendo = () => ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)

function refrescar() {
  if (enApp && document.visibilityState === 'visible' && !hayHojaAbierta() && !escribiendo()) {
    void pintar(true)
  }
}

window.addEventListener('hashchange', () => void pintar())
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') {
    return
  }
  if (enApp) {
    refrescar()
  } else if (!document.querySelector('form')) {
    void arrancar()
  }
})
setInterval(refrescar, REFRESCO)

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js').catch(() => undefined)
}
void arrancar()
