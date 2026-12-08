// Face ID and other device passkeys (WebAuthn). The phone keeps a private key that never leaves it and
// signs a challenge from Arcan after checking it is Angel; the computer checks the signature.
// Safari only opens the Face ID sheet inside a tap, so the challenge is fetched ahead of time and renewed:
// when Angel taps, it is ready and nothing waits on the network.
import { api } from './api.js'

const RENOVAR_MS = 4 * 60_000
const VIDA_MS = 4.5 * 60_000
const CLAVE_LLAVE = 'arcan-llave'

export const hayLlaves = () =>
  Boolean(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create)

/** This app already used Face ID on this device: the sign-in screen offers it first. */
export function llaveRecordada() {
  try {
    return hayLlaves() && localStorage.getItem(CLAVE_LLAVE) === '1'
  } catch {
    return false
  }
}

export function recordarLlave(si) {
  try {
    if (si) {
      localStorage.setItem(CLAVE_LLAVE, '1')
    } else {
      localStorage.removeItem(CLAVE_LLAVE)
    }
  } catch {
    // Without storage only the order of the buttons changes.
  }
}

const UA = navigator.userAgent
const esIpad = /iPad/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1)
export const NOMBRE =
  /iPhone|iPod/.test(UA) || esIpad
    ? 'Face ID'
    : /Macintosh/.test(UA)
      ? 'Touch ID'
      : 'la llave de este dispositivo'

const aBytes = (texto) => {
  const b64 = texto.replace(/-/g, '+').replace(/_/g, '/')
  return Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0))
}
const aTexto = (bufer) => {
  let binario = ''
  for (const b of new Uint8Array(bufer)) {
    binario += String.fromCharCode(b)
  }
  return btoa(binario).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function porAdelantado(pedir) {
  let opciones = null
  let cuando = 0
  let enCurso = null
  const traer = () => {
    enCurso ??= pedir()
      .then((r) => {
        opciones = r.publicKey
        cuando = Date.now()
      })
      .catch(() => {
        opciones = null
      })
      .finally(() => {
        enCurso = null
      })
    return enCurso
  }
  return {
    traer,
    /** Fresh options, used up: each challenge is good once. */
    listo() {
      const frescas = opciones && Date.now() - cuando < VIDA_MS ? opciones : null
      opciones = null
      return frescas
    }
  }
}

function nombreDelAparato() {
  const aparato = /iPhone/.test(UA)
    ? 'iPhone'
    : esIpad
      ? 'iPad'
      : /Android/.test(UA)
        ? 'Android'
        : /Macintosh/.test(UA)
          ? 'Mac'
          : /Windows/.test(UA)
            ? 'Windows'
            : 'Dispositivo'
  const app = window.matchMedia('(display-mode: standalone)').matches ? ' (app)' : ''
  return aparato + app
}

function explicar(error, alActivar) {
  const e = new Error(error?.message || `No se pudo usar ${NOMBRE}.`)
  if (error?.name === 'NotAllowedError') {
    e.message = 'Cancelado.'
    e.cancelado = true
  } else if (error?.name === 'InvalidStateError' && alActivar) {
    e.message = `Este dispositivo ya tenía ${NOMBRE} activado en Arcan.`
    e.yaEstaba = true
  } else if (error?.name === 'SecurityError' || error?.name === 'NotSupportedError') {
    e.message = `Este navegador no deja usar ${NOMBRE} aquí.`
  }
  return e
}

const retoEntrada = porAdelantado(() => api.opcionesEntrada())
let renovacion = 0

/** Called when the sign-in screen is painted: keeps a challenge ready while it stays on screen. */
export function prepararEntrada() {
  if (!hayLlaves()) {
    return
  }
  void retoEntrada.traer()
  clearInterval(renovacion)
  renovacion = setInterval(() => {
    if (!document.querySelector('.entrar')) {
      clearInterval(renovacion)
    } else if (document.visibilityState === 'visible') {
      void retoEntrada.traer()
    }
  }, RENOVAR_MS)
}

// Back from the background the phone has paused timers, so the challenge may be stale.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && document.querySelector('.entrar') && hayLlaves()) {
    void retoEntrada.traer()
  }
})

export async function entrarConLlave() {
  let opciones = retoEntrada.listo()
  if (!opciones) {
    await retoEntrada.traer()
    opciones = retoEntrada.listo()
  }
  if (!opciones) {
    throw new Error('Sin conexión con Arcan.')
  }
  let credencial
  try {
    credencial = await navigator.credentials.get({
      publicKey: {
        challenge: aBytes(opciones.challenge),
        rpId: opciones.rpId,
        timeout: opciones.timeout,
        userVerification: opciones.userVerification,
        allowCredentials: []
      }
    })
  } catch (error) {
    void retoEntrada.traer()
    throw explicar(error, false)
  }
  try {
    return await api.entrarConLlave({
      id: credencial.id,
      clientDataJSON: aTexto(credencial.response.clientDataJSON),
      authenticatorData: aTexto(credencial.response.authenticatorData),
      signature: aTexto(credencial.response.signature)
    })
  } catch (error) {
    void retoEntrada.traer()
    throw error
  }
}

const retoAlta = porAdelantado(() => api.opcionesAlta())

/** Called when a screen that offers turning Face ID on is painted (needs the session). */
export function prepararAlta() {
  if (hayLlaves()) {
    void retoAlta.traer()
  }
}

/** Creates the key on this device and registers it; returns the device list. */
export async function activarLlave() {
  let opciones = retoAlta.listo()
  if (!opciones) {
    await retoAlta.traer()
    opciones = retoAlta.listo()
  }
  if (!opciones) {
    throw new Error('Sin conexión con Arcan.')
  }
  let credencial
  try {
    credencial = await navigator.credentials.create({
      publicKey: {
        ...opciones,
        challenge: aBytes(opciones.challenge),
        user: { ...opciones.user, id: aBytes(opciones.user.id) },
        excludeCredentials: (opciones.excludeCredentials || []).map((c) => ({
          ...c,
          id: aBytes(c.id)
        }))
      }
    })
  } catch (error) {
    void retoAlta.traer()
    throw explicar(error, true)
  }
  try {
    return await api.darDeAltaLlave({
      id: credencial.id,
      clientDataJSON: aTexto(credencial.response.clientDataJSON),
      attestationObject: aTexto(credencial.response.attestationObject),
      nombre: nombreDelAparato()
    })
  } finally {
    void retoAlta.traer()
  }
}
