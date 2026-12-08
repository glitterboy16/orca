// Admin password hash and the signed session cookie for the phone app. Pure: no files, no Electron.
import { createHash, createHmac, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

const SCRYPT = { N: 1 << 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }
const LARGO_HASH = 32
export const DURACION_SESION = 30 * 24 * 3_600_000
// Renewing on every call would rewrite the cookie constantly; once an hour keeps a used phone signed in.
const RENOVAR_TRAS = 3_600_000

function derivar(clave: string, sal: Buffer): Promise<Buffer> {
  return new Promise((resolver, rechazar) =>
    scrypt(clave.normalize('NFC'), sal, LARGO_HASH, SCRYPT, (error, hash) =>
      error ? rechazar(error) : resolver(hash)
    )
  )
}

export async function hashClave(clave: string): Promise<string> {
  const sal = randomBytes(16)
  const hash = await derivar(clave, sal)
  return `scrypt1$${sal.toString('base64url')}$${hash.toString('base64url')}`
}

export async function claveCorrecta(clave: string, guardada: string | null): Promise<boolean> {
  const [version, sal, hash] = (guardada ?? '').split('$')
  if (version !== 'scrypt1' || !sal || !hash || clave.length > 500) {
    return false
  }
  const esperado = Buffer.from(hash, 'base64url')
  const dado = await derivar(clave, Buffer.from(sal, 'base64url'))
  return esperado.length === dado.length && timingSafeEqual(esperado, dado)
}

/** Constant time over a digest, so the length does not leak either. */
export function textosIguales(a: string, b: string): boolean {
  const resumen = (t: string): Buffer => createHash('sha256').update(t, 'utf8').digest()
  return timingSafeEqual(resumen(a), resumen(b))
}

function firma(secreto: Buffer, cuerpo: string): string {
  return createHmac('sha256', secreto).update(`sesion|${cuerpo}`).digest('base64url')
}

/** `generacion` goes up when the password changes, which signs every phone out. */
export function nuevaSesion(secreto: Buffer, generacion: number, ahora = Date.now()): string {
  const cuerpo = `v1.${generacion}.${ahora + DURACION_SESION}.${randomBytes(9).toString('base64url')}`
  return `${cuerpo}.${firma(secreto, cuerpo)}`
}

/** When the session expires, or 0 when the cookie is missing, forged, stale or expired. */
export function caducidadSesion(
  valor: string | null,
  secreto: Buffer,
  generacion: number,
  ahora = Date.now()
): number {
  if (!valor || valor.length > 300) {
    return 0
  }
  const corte = valor.lastIndexOf('.')
  const cuerpo = valor.slice(0, corte)
  if (corte <= 0 || !textosIguales(valor.slice(corte + 1), firma(secreto, cuerpo))) {
    return 0
  }
  const [version, gen, caduca] = cuerpo.split('.')
  if (version !== 'v1' || gen !== String(generacion) || !/^\d+$/.test(caduca ?? '')) {
    return 0
  }
  const momento = Number(caduca)
  return momento > ahora ? momento : 0
}

export function convieneRenovar(caduca: number, ahora = Date.now()): boolean {
  return caduca > 0 && caduca - ahora < DURACION_SESION - RENOVAR_TRAS
}
