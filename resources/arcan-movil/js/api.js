// Calls to Arcan on the computer. A 401 with `sinSesion` means the session ended: the app shows sign-in.

let alPerderSesion = () => {}

export function cuandoSeCierreLaSesion(escucha) {
  alPerderSesion = escucha
}

export class SinConexion extends Error {
  constructor() {
    super('No llego a Arcan. Mira que el ordenador esté encendido y Tailscale activo en el móvil.')
    this.sinConexion = true
  }
}

async function pedir(ruta, cuerpo) {
  let respuesta
  try {
    respuesta = await fetch(
      ruta,
      cuerpo === undefined
        ? { credentials: 'same-origin', cache: 'no-store' }
        : {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(cuerpo)
          }
    )
  } catch {
    throw new SinConexion()
  }
  // Tailscale answers 502 when it reaches the computer but Arcan is closed.
  if (respuesta.status === 502 || respuesta.status === 503 || respuesta.status === 504) {
    throw new SinConexion()
  }
  let datos = null
  try {
    datos = await respuesta.json()
  } catch {
    datos = null
  }
  if (respuesta.status === 401 && datos?.sinSesion) {
    alPerderSesion()
  }
  if (!respuesta.ok) {
    throw new Error(datos?.error || `Arcan ha respondido ${respuesta.status}.`)
  }
  return datos
}

export const api = {
  sesion: () => pedir('/api/sesion'),
  entrar: (usuario, clave) => pedir('/api/entrar', { usuario, clave }),
  salir: () => pedir('/api/salir', {}),
  opcionesEntrada: () => pedir('/api/llaves/entrada/opciones', {}),
  entrarConLlave: (respuesta) => pedir('/api/llaves/entrada', respuesta),
  opcionesAlta: () => pedir('/api/llaves/alta/opciones', {}),
  darDeAltaLlave: (respuesta) => pedir('/api/llaves/alta', respuesta),
  llaves: () => pedir('/api/llaves'),
  quitarLlave: (id) => pedir('/api/llaves/quitar', { id }),
  actualizarResumen: (duenoId) => pedir('/api/resumen/actualizar', { duenoId }),
  resumenesEnCurso: () => pedir('/api/resumen/en-curso')
}

/** Same operations as the desktop app; the computer decides which ones the phone may use. */
export async function invocar(metodo, params) {
  const respuesta = await pedir('/api/invocar', { metodo, params })
  if (!respuesta.ok) {
    throw new Error(respuesta.error)
  }
  return respuesta.valor
}
