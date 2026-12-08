// Face ID and other device passkeys (WebAuthn), checked here without packages. The phone signs a one-time
// challenge with a private key that never leaves it, after Face ID; this checks that signature against the
// public key saved when the device was added. Attestation (which brand of device) is not asked for: adding
// a device already needs a signed-in session. Only ES256 keys, the kind Apple, Android and Windows use.
import { createHash, createPublicKey, verify } from 'node:crypto'
import { textosIguales } from './arcan-movil-cripto'

export type ClaveEs256 = { kty: 'EC'; crv: 'P-256'; x: string; y: string }

export type LlaveGuardada = {
  id: string
  clave: ClaveEs256
  contador: number
  rpId: string
  nombre: string
  creada: number
  usada: number | null
}

export class ErrorLlave extends Error {}

const PRESENTE = 0x01
const VERIFICADO = 0x04
const CON_CREDENCIAL = 0x40
const MAX_CAMPO = 8192

export function deB64u(texto: unknown, maximo = MAX_CAMPO): Buffer {
  if (typeof texto !== 'string' || !texto || texto.length > maximo || !/^[\w-]+$/.test(texto)) {
    throw new ErrorLlave('campo vacío, largo o que no es base64url')
  }
  return Buffer.from(texto, 'base64url')
}

/** One CBOR item from `pos`: definite lengths, ints, byte and text strings, arrays, maps, booleans, null. */
export function cbor(datos: Buffer, pos = 0, fondo = 0): [unknown, number] {
  if (fondo > 8 || pos >= datos.length) {
    throw new ErrorLlave('CBOR cortado o demasiado anidado')
  }
  const inicial = datos[pos]
  const tipo = inicial >> 5
  const info = inicial & 0x1f
  pos += 1
  if (tipo === 7) {
    const simples: Record<number, unknown> = { 20: false, 21: true, 22: null }
    if (info in simples) {
      return [simples[info], pos]
    }
    throw new ErrorLlave('CBOR con un valor que no se admite')
  }
  let valor = info
  if (info >= 24 && info <= 26) {
    const largo = 1 << (info - 24)
    if (pos + largo > datos.length) {
      throw new ErrorLlave('CBOR cortado')
    }
    valor = datos.readUIntBE(pos, largo)
    pos += largo
  } else if (info > 26) {
    throw new ErrorLlave('CBOR con longitud indefinida o demasiado grande')
  }
  if (tipo === 0) {
    return [valor, pos]
  }
  if (tipo === 1) {
    return [-1 - valor, pos]
  }
  if (tipo === 2 || tipo === 3) {
    if (pos + valor > datos.length) {
      throw new ErrorLlave('CBOR cortado')
    }
    const trozo = datos.subarray(pos, pos + valor)
    return [tipo === 2 ? Buffer.from(trozo) : trozo.toString('utf8'), pos + valor]
  }
  if ((tipo === 4 || tipo === 5) && valor > 64) {
    throw new ErrorLlave('CBOR demasiado largo')
  }
  if (tipo === 4) {
    const lista: unknown[] = []
    for (let i = 0; i < valor; i++) {
      const [elemento, siguiente] = cbor(datos, pos, fondo + 1)
      lista.push(elemento)
      pos = siguiente
    }
    return [lista, pos]
  }
  if (tipo === 5) {
    const mapa = new Map<unknown, unknown>()
    for (let i = 0; i < valor; i++) {
      const [clave, trasClave] = cbor(datos, pos, fondo + 1)
      if ((typeof clave !== 'number' && typeof clave !== 'string') || mapa.has(clave)) {
        throw new ErrorLlave('CBOR con una clave repetida o que no se admite')
      }
      const [contenido, siguiente] = cbor(datos, trasClave, fondo + 1)
      mapa.set(clave, contenido)
      pos = siguiente
    }
    return [mapa, pos]
  }
  throw new ErrorLlave('CBOR con etiquetas')
}

export type Esperado = { reto: string; origen: string }

function comprobarCliente(crudo: Buffer, tipo: string, esperado: Esperado): void {
  let datos: { type?: unknown; challenge?: unknown; origin?: unknown; crossOrigin?: unknown }
  try {
    datos = JSON.parse(crudo.toString('utf8'))
  } catch {
    throw new ErrorLlave('clientDataJSON no es JSON')
  }
  if (datos.type !== tipo) {
    throw new ErrorLlave('operación equivocada')
  }
  if (typeof datos.challenge !== 'string' || !textosIguales(datos.challenge, esperado.reto)) {
    throw new ErrorLlave('reto que no es el pedido')
  }
  if (datos.origin !== esperado.origen || datos.crossOrigin === true) {
    throw new ErrorLlave('origen que no es esta web')
  }
}

const sha256 = (datos: Buffer | string): Buffer => createHash('sha256').update(datos).digest()

type Autenticador = { flags: number; contador: number }

function leerAutenticador(datos: Buffer, rpId: string): Autenticador {
  if (datos.length < 37) {
    throw new ErrorLlave('authenticatorData corto')
  }
  if (!datos.subarray(0, 32).equals(sha256(rpId))) {
    throw new ErrorLlave('firmado para otra web')
  }
  const flags = datos[32]
  // Verified means Face ID, a fingerprint or the device code: presence alone is a tap.
  if (!(flags & PRESENTE) || !(flags & VERIFICADO)) {
    throw new ErrorLlave('sin verificar a la persona')
  }
  return { flags, contador: datos.readUInt32BE(33) }
}

function claveDeCose(cose: unknown): ClaveEs256 {
  if (!(cose instanceof Map)) {
    throw new ErrorLlave('clave pública mal formada')
  }
  const x = cose.get(-2)
  const y = cose.get(-3)
  if (cose.get(1) !== 2 || cose.get(3) !== -7 || cose.get(-1) !== 1) {
    throw new ErrorLlave('solo se admiten llaves ES256 (P-256)')
  }
  if (!Buffer.isBuffer(x) || !Buffer.isBuffer(y) || x.length !== 32 || y.length !== 32) {
    throw new ErrorLlave('clave pública mal formada')
  }
  const clave: ClaveEs256 = {
    kty: 'EC',
    crv: 'P-256',
    x: x.toString('base64url'),
    y: y.toString('base64url')
  }
  try {
    // Importing checks the point is on the curve.
    createPublicKey({ key: clave, format: 'jwk' })
  } catch {
    throw new ErrorLlave('clave pública fuera de la curva')
  }
  return clave
}

export type Alta = { id?: unknown; clientDataJSON?: unknown; attestationObject?: unknown }

/** The response of navigator.credentials.create(), as the key to save. */
export function comprobarAlta(
  alta: Alta,
  esperado: Esperado & { rpId: string }
): Pick<LlaveGuardada, 'id' | 'clave' | 'contador' | 'rpId'> {
  const id = deB64u(alta.id, 1400)
  comprobarCliente(deB64u(alta.clientDataJSON), 'webauthn.create', esperado)
  const [atestacion] = cbor(deB64u(alta.attestationObject, 16_384))
  const datos = atestacion instanceof Map ? atestacion.get('authData') : null
  if (!Buffer.isBuffer(datos)) {
    throw new ErrorLlave('attestationObject sin authData')
  }
  const { flags, contador } = leerAutenticador(datos, esperado.rpId)
  if (!(flags & CON_CREDENCIAL) || datos.length < 55) {
    throw new ErrorLlave('alta sin credencial')
  }
  const largoId = datos.readUInt16BE(53)
  const idFirmado = datos.subarray(55, 55 + largoId)
  if (largoId === 0 || !idFirmado.equals(id)) {
    throw new ErrorLlave('identificador de llave que no coincide')
  }
  const [cose] = cbor(datos, 55 + largoId)
  return { id: id.toString('base64url'), clave: claveDeCose(cose), contador, rpId: esperado.rpId }
}

export type Entrada = {
  id?: unknown
  clientDataJSON?: unknown
  authenticatorData?: unknown
  signature?: unknown
}

/** Checks navigator.credentials.get() against the saved key; returns the new signature counter. */
export function comprobarEntrada(
  entrada: Entrada,
  llave: LlaveGuardada,
  esperado: Esperado
): number {
  const cliente = deB64u(entrada.clientDataJSON)
  comprobarCliente(cliente, 'webauthn.get', esperado)
  const datos = deB64u(entrada.authenticatorData)
  const { contador } = leerAutenticador(datos, llave.rpId)
  const firma = deB64u(entrada.signature, 200)
  const firmado = Buffer.concat([datos, sha256(cliente)])
  const clave = createPublicKey({ key: llave.clave, format: 'jwk' })
  if (!verify('sha256', firmado, { key: clave, dsaEncoding: 'der' }, firma)) {
    throw new ErrorLlave('firma que no es de esta llave')
  }
  // Synced passkeys always send 0; a counter that goes back means a copied key.
  if ((contador !== 0 || llave.contador !== 0) && contador <= llave.contador) {
    throw new ErrorLlave('contador que retrocede')
  }
  return contador
}
