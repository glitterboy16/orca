// Keeps the app's own files so it opens even when the computer is off; the data always comes live.
const CACHE = 'arcan-movil-1'
const ARCHIVOS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/css/arcan.css',
  '/css/piezas.css',
  '/js/api.js',
  '/js/app.js',
  '/js/dom.js',
  '/js/entrada.js',
  '/js/faceid.js',
  '/js/iconos.js',
  '/js/logotipo.js',
  '/js/vistas/anotar.js',
  '/js/vistas/cuenta.js',
  '/js/vistas/empresas.js',
  '/js/vistas/ficha.js',
  '/js/vistas/ficha-datos.js',
  '/js/vistas/hoy.js',
  '/js/vistas/mensajes.js',
  '/js/vistas/tareas.js',
  '/fuentes/Archivo-Variable.woff2',
  '/fuentes/Geist-Variable.woff2',
  '/iconos/icono-192.png'
]

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(ARCHIVOS))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((claves) => Promise.all(claves.filter((c) => c !== CACHE).map((c) => caches.delete(c))))
      .then(() => self.clients.claim())
  )
})

// Network first, so a change on the computer shows at once; the copy is only for when it is off.
self.addEventListener('fetch', (evento) => {
  const url = new URL(evento.request.url)
  if (
    evento.request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/')
  ) {
    return
  }
  evento.respondWith(
    fetch(evento.request)
      .then((respuesta) => {
        if (respuesta.ok) {
          const copia = respuesta.clone()
          void caches.open(CACHE).then((cache) => cache.put(evento.request, copia))
        }
        return respuesta
      })
      .catch(() =>
        caches
          .match(evento.request, { ignoreSearch: true })
          .then((guardada) => guardada ?? caches.match('/index.html'))
      )
  )
})
