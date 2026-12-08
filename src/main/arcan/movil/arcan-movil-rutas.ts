// The phone app's API. Signing in (password or Face ID) is open; everything else needs the admin session.
import { createHash, randomBytes } from 'node:crypto'
import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import type { ArcanMetodo } from '../../../shared/arcan/arcan-ipc'
import { accesoMovil } from './arcan-movil-acceso'
import { convieneRenovar } from './arcan-movil-cripto'
import { comprobarAlta, comprobarEntrada, deB64u, ErrorLlave } from './arcan-movil-llaves'
import { actualizarResumenEnSegundoPlano, resumenesEnCurso } from './arcan-movil-resumenes'

export type Sitio = { rpId: string; origen: string }
export type Peticion = {
  metodo: string
  ruta: string
  sitio: Sitio
  cookie: string | null
  cuerpo: unknown
}
/** `cookie`: a value sets the session, null clears it, undefined leaves it. */
export type Respuesta = { estado: number; json: unknown; cookie?: string | null }

// What the phone may do: read, tasks, the daily review and summaries. Not settings, files or passwords.
const PERMITIDOS: ReadonlySet<string> = new Set([
  'estado.obtener',
  'bovedas.listar',
  'empresas.listar',
  'empresas.obtener',
  'duenos.listar',
  'tareas.crear',
  'tareas.marcar',
  'tareas.borrar',
  'tareas.pendientesBoveda',
  'whatsapp.estado',
  'whatsapp.repasar',
  'whatsapp.mensajes',
  'whatsapp.imagen',
  'whatsapp.marcarVisto',
  'whatsapp.nuevosBoveda',
  'resumenes.obtener',
  'biblioteca.listar'
] satisfies ArcanMetodo[])

const VIDA_RETO = 5 * 60_000
const retos = new Map<string, { tipo: 'alta' | 'entrada'; caduca: number }>()
// WebAuthn's user handle; not secret, and one fixed value makes a new passkey replace the old one.
const USUARIO_LLAVES = createHash('sha256').update('arcan-admin').digest().subarray(0, 16)

function nuevoReto(tipo: 'alta' | 'entrada'): string {
  const ahora = Date.now()
  for (const [reto, { caduca }] of retos) {
    if (caduca <= ahora || retos.size > 200) {
      retos.delete(reto)
    }
  }
  const reto = randomBytes(32).toString('base64url')
  retos.set(reto, { tipo, caduca: ahora + VIDA_RETO })
  return reto
}

/** The challenge the device signed, used up whether or not the rest checks out. */
function gastarReto(clientDataJSON: unknown, tipo: 'alta' | 'entrada'): string {
  let reto: unknown
  try {
    reto = JSON.parse(deB64u(clientDataJSON).toString('utf8')).challenge
  } catch {
    throw new ErrorLlave('clientDataJSON ilegible')
  }
  const guardado = typeof reto === 'string' ? retos.get(reto) : undefined
  if (typeof reto !== 'string' || !guardado) {
    throw new ErrorLlave('reto desconocido o ya usado')
  }
  retos.delete(reto)
  if (guardado.tipo !== tipo || guardado.caduca <= Date.now()) {
    throw new ErrorLlave('reto caducado o de otra operación')
  }
  return reto
}

const Entrar = lazyZodSchema(() =>
  z.object({ usuario: z.string().max(100), clave: z.string().max(500) })
)
const Invocar = lazyZodSchema(() =>
  z.object({ metodo: z.string().max(60), params: z.unknown().optional() })
)
const ConId = lazyZodSchema(() => z.object({ id: z.string().min(1).max(2000) }))
const NombreLlave = lazyZodSchema(() =>
  z.object({ nombre: z.string().max(60).catch('Dispositivo') })
)
const ConDueno = lazyZodSchema(() => z.object({ duenoId: z.string().min(1).max(100) }))

const json = (estado: number, cuerpo: unknown, cookie?: string | null): Respuesta => ({
  estado,
  json: cuerpo,
  cookie
})
function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor)
}
const objeto = (cuerpo: unknown): Record<string, unknown> => (esRegistro(cuerpo) ? cuerpo : {})

async function sesionAbierta(): Promise<Respuesta> {
  return json(200, { conSesion: true }, await accesoMovil.nuevaCookie())
}

async function abiertas(p: Peticion): Promise<Respuesta | null> {
  const r = `${p.metodo} ${p.ruta}`
  if (r === 'GET /api/sesion') {
    const caduca = await accesoMovil.caducidad(p.cookie)
    return json(200, {
      conSesion: caduca > 0,
      configurado: await accesoMovil.configurado(),
      bloqueadaMinutos: accesoMovil.minutosBloqueada()
    })
  }
  if (r === 'POST /api/entrar') {
    const { usuario, clave } = Entrar.parse(p.cuerpo)
    if (await accesoMovil.comprobarCredenciales(usuario, clave)) {
      return sesionAbierta()
    }
    const minutos = accesoMovil.minutosBloqueada()
    const error = minutos
      ? `Demasiados intentos. La contraseña vuelve a funcionar en ${minutos} min; Face ID sigue funcionando.`
      : 'Usuario o contraseña incorrectos.'
    return json(401, { error })
  }
  if (r === 'POST /api/salir') {
    return json(200, { conSesion: false }, null)
  }
  if (r === 'POST /api/llaves/entrada/opciones') {
    const publicKey = {
      challenge: nuevoReto('entrada'),
      rpId: p.sitio.rpId,
      timeout: 60_000,
      userVerification: 'required'
    }
    return json(200, { publicKey })
  }
  if (r === 'POST /api/llaves/entrada') {
    const cuerpo = objeto(p.cuerpo)
    const reto = gastarReto(cuerpo.clientDataJSON, 'entrada')
    const llave = (await accesoMovil.llaves()).find((l) => l.id === cuerpo.id)
    if (!llave) {
      throw new ErrorLlave('dispositivo sin Face ID activado en Arcan')
    }
    const contador = comprobarEntrada(cuerpo, llave, { reto, origen: p.sitio.origen })
    await accesoMovil.usarLlave(llave.id, contador)
    return sesionAbierta()
  }
  return null
}

async function conSesion(p: Peticion): Promise<Respuesta> {
  const r = `${p.metodo} ${p.ruta}`
  if (r === 'POST /api/invocar') {
    const { metodo, params } = Invocar.parse(p.cuerpo)
    if (!PERMITIDOS.has(metodo)) {
      return json(403, { ok: false, error: 'Eso solo se puede hacer desde Arcan en el ordenador.' })
    }
    // Loaded here: arcan-ipc pulls in every handler, and this module is part of that graph.
    const { invocarArcan } = await import('../arcan-ipc')
    const respuesta = await invocarArcan(metodo, params)
    if (respuesta.ok && (metodo === 'whatsapp.estado' || metodo === 'whatsapp.repasar')) {
      // The linking code would let whoever holds the phone link another WhatsApp.
      return json(200, { ...respuesta, valor: { ...objeto(respuesta.valor), qr: null } })
    }
    return json(200, respuesta)
  }
  if (r === 'POST /api/resumen/actualizar') {
    actualizarResumenEnSegundoPlano(ConDueno.parse(p.cuerpo).duenoId)
    return json(200, resumenesEnCurso())
  }
  if (r === 'GET /api/resumen/en-curso') {
    return json(200, resumenesEnCurso())
  }
  if (r === 'POST /api/llaves/alta/opciones') {
    const publicKey = {
      challenge: nuevoReto('alta'),
      rp: { id: p.sitio.rpId, name: 'Arcan' },
      user: { id: USUARIO_LLAVES.toString('base64url'), name: 'admin', displayName: 'Arcan' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
      attestation: 'none',
      timeout: 120_000,
      excludeCredentials: (await accesoMovil.llaves())
        .filter((l) => l.rpId === p.sitio.rpId)
        .map((l) => ({ type: 'public-key', id: l.id }))
    }
    return json(200, { publicKey })
  }
  if (r === 'POST /api/llaves/alta') {
    const cuerpo = objeto(p.cuerpo)
    const reto = gastarReto(cuerpo.clientDataJSON, 'alta')
    const alta = comprobarAlta(cuerpo, { reto, origen: p.sitio.origen, rpId: p.sitio.rpId })
    const { nombre } = NombreLlave.parse(cuerpo)
    await accesoMovil.anadirLlave({ ...alta, nombre, creada: Date.now(), usada: null })
    return json(200, (await accesoMovil.publico()).llaves)
  }
  if (r === 'GET /api/llaves') {
    return json(200, (await accesoMovil.publico()).llaves)
  }
  if (r === 'POST /api/llaves/quitar') {
    await accesoMovil.quitarLlave(ConId.parse(p.cuerpo).id)
    return json(200, (await accesoMovil.publico()).llaves)
  }
  return json(404, { error: 'No existe.' })
}

export async function atenderApi(p: Peticion): Promise<Respuesta> {
  try {
    const abierta = await abiertas(p)
    if (abierta) {
      return abierta
    }
    const caduca = await accesoMovil.caducidad(p.cookie)
    if (!caduca) {
      return json(401, { error: 'Entra otra vez.', sinSesion: true })
    }
    const respuesta = await conSesion(p)
    if (respuesta.cookie === undefined && convieneRenovar(caduca)) {
      return { ...respuesta, cookie: await accesoMovil.nuevaCookie() }
    }
    return respuesta
  } catch (error) {
    if (error instanceof z.ZodError) {
      return json(400, { error: 'Faltan datos o no son válidos.' })
    }
    if (error instanceof ErrorLlave) {
      console.warn('[arcan] Face ID refused:', error.message)
      return json(401, {
        error: 'Face ID no ha valido. Prueba otra vez o entra con la contraseña.'
      })
    }
    console.warn('[arcan] phone API failed:', error)
    return json(500, { error: error instanceof Error ? error.message : String(error) })
  }
}
