import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { caducidadSesion, claveCorrecta, hashClave, nuevaSesion } from './arcan-movil-cripto'
import { comprobarAlta, comprobarEntrada, type LlaveGuardada } from './arcan-movil-llaves'

const RP = 'arcan.tail0.ts.net'
const ORIGEN = `https://${RP}`
const b64u = (b: Buffer | string): string => Buffer.from(b).toString('base64url')
const sha = (d: Buffer | string): Buffer => createHash('sha256').update(d).digest()

function cabecera(tipo: number, n: number): Buffer {
  if (n < 24) {
    return Buffer.from([(tipo << 5) | n])
  }
  return n < 256
    ? Buffer.from([(tipo << 5) | 24, n])
    : Buffer.from([(tipo << 5) | 25, n >> 8, n & 255])
}
function cborDe(v: unknown): Buffer {
  if (typeof v === 'number') {
    return v >= 0 ? cabecera(0, v) : cabecera(1, -1 - v)
  }
  if (typeof v === 'string') {
    return Buffer.concat([cabecera(3, Buffer.byteLength(v)), Buffer.from(v)])
  }
  if (Buffer.isBuffer(v)) {
    return Buffer.concat([cabecera(2, v.length), v])
  }
  if (!(v instanceof Map)) {
    throw new Error('tipo CBOR no admitido en la prueba')
  }
  const pares = [...v]
  return Buffer.concat([
    cabecera(5, pares.length),
    ...pares.flatMap(([k, x]) => [cborDe(k), cborDe(x)])
  ])
}

function dispositivo() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  const jwk = publicKey.export({ format: 'jwk' })
  const id = Buffer.from('llave-del-iphone')
  const datosAuth = (flags: number, contador: number, extra = Buffer.alloc(0)): Buffer => {
    const c = Buffer.alloc(4)
    c.writeUInt32BE(contador)
    return Buffer.concat([sha(RP), Buffer.from([flags]), c, extra])
  }
  const cliente = (type: string, reto: string, origin = ORIGEN): Buffer =>
    Buffer.from(JSON.stringify({ type, challenge: reto, origin }))
  return {
    alta(reto: string, origen = ORIGEN) {
      const cose = new Map<number, unknown>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, Buffer.from(jwk.x!, 'base64url')],
        [-3, Buffer.from(jwk.y!, 'base64url')]
      ])
      const largo = Buffer.from([0, id.length])
      const credencial = Buffer.concat([Buffer.alloc(16), largo, id, cborDe(cose)])
      const atestacion = new Map<string, unknown>([
        ['fmt', 'none'],
        ['attStmt', new Map()],
        ['authData', datosAuth(0x45, 0, credencial)]
      ])
      return {
        id: b64u(id),
        clientDataJSON: b64u(cliente('webauthn.create', reto, origen)),
        attestationObject: b64u(cborDe(atestacion))
      }
    },
    entrada(reto: string, { flags = 0x05, contador = 0 } = {}) {
      const auth = datosAuth(flags, contador)
      const cd = cliente('webauthn.get', reto)
      const firma = sign('sha256', Buffer.concat([auth, sha(cd)]), privateKey)
      return {
        id: b64u(id),
        clientDataJSON: b64u(cd),
        authenticatorData: b64u(auth),
        signature: b64u(firma)
      }
    }
  }
}

describe('Face ID (WebAuthn)', () => {
  it('adds a device and then only accepts its own fresh, verified signatures', () => {
    const iphone = dispositivo()
    const alta = comprobarAlta(iphone.alta('reto-1'), { reto: 'reto-1', origen: ORIGEN, rpId: RP })
    const llave: LlaveGuardada = { ...alta, nombre: 'iPhone', creada: 0, usada: null }

    expect(
      comprobarEntrada(iphone.entrada('reto-2'), llave, { reto: 'reto-2', origen: ORIGEN })
    ).toBe(0)

    const esperado = { reto: 'reto-3', origen: ORIGEN }
    expect(() => comprobarEntrada(iphone.entrada('otro'), llave, esperado)).toThrow()
    expect(() =>
      comprobarEntrada(iphone.entrada('reto-3'), llave, {
        ...esperado,
        origen: 'https://evil.ts.net'
      })
    ).toThrow()
    expect(() =>
      comprobarEntrada(iphone.entrada('reto-3', { flags: 0x01 }), llave, esperado)
    ).toThrow()
    expect(() => comprobarEntrada(dispositivo().entrada('reto-3'), llave, esperado)).toThrow()
    expect(() =>
      comprobarEntrada(iphone.entrada('reto-3'), { ...llave, rpId: 'otra.ts.net' }, esperado)
    ).toThrow()
    expect(() =>
      comprobarEntrada(
        iphone.entrada('reto-3', { contador: 4 }),
        { ...llave, contador: 5 },
        esperado
      )
    ).toThrow()
    expect(() =>
      comprobarAlta(iphone.alta('reto-4', 'https://evil.ts.net'), {
        reto: 'reto-4',
        origen: ORIGEN,
        rpId: RP
      })
    ).toThrow()
  })
})

describe('admin password and session cookie', () => {
  it('accepts only the right password and only untampered, current sessions', async () => {
    const guardada = await hashClave('una clave larga')
    expect(guardada).not.toContain('una clave larga')
    expect(await claveCorrecta('una clave larga', guardada)).toBe(true)
    expect(await claveCorrecta('una clave larg', guardada)).toBe(false)
    expect(await claveCorrecta('una clave larga', null)).toBe(false)

    const secreto = Buffer.alloc(32, 7)
    const sesion = nuevaSesion(secreto, 3, 1_000)
    expect(caducidadSesion(sesion, secreto, 3, 2_000)).toBeGreaterThan(2_000)
    expect(caducidadSesion(sesion, secreto, 4, 2_000)).toBe(0)
    expect(caducidadSesion(sesion, Buffer.alloc(32, 8), 3, 2_000)).toBe(0)
    expect(caducidadSesion(sesion.replace('v1.3.', 'v1.3.9'), secreto, 3, 2_000)).toBe(0)
    expect(caducidadSesion(sesion, secreto, 3, 1_000 + 31 * 24 * 3_600_000)).toBe(0)
  })
})
