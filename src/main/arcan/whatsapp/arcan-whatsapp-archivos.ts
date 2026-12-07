import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { extname, join, relative, isAbsolute } from 'node:path'
import { carpetaArcan } from '../arcan-servicio'

const EXTENSIONES: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'audio/ogg': '.ogg',
  'audio/mpeg': '.mp3',
  'audio/mp4': '.m4a',
  'application/pdf': '.pdf'
}

const TIPOS_IMAGEN: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif'
}

const MAXIMO_VISTA = 15 * 1024 * 1024

// Anything a contact sends could be a program; only documents and media open with one click.
const SE_PUEDEN_ABRIR = new Set([
  ...Object.keys(TIPOS_IMAGEN),
  '.pdf',
  '.txt',
  '.csv',
  '.doc',
  '.docx',
  '.xls',
  '.xlsx',
  '.ppt',
  '.pptx',
  '.odt',
  '.ods',
  '.mp4',
  '.mov',
  '.webm',
  '.ogg',
  '.opus',
  '.mp3',
  '.m4a',
  '.wav'
])

export function sePuedeAbrir(ruta: string): boolean {
  return SE_PUEDEN_ABRIR.has(extname(ruta).toLowerCase())
}

export function carpetaArchivos(): string {
  return join(carpetaArcan(), 'archivos')
}

export function limpio(texto: string, maximo: number): string {
  return texto
    .replace(/[^\p{L}\p{N}._ -]+/gu, '')
    .trim()
    .slice(0, maximo)
}

function fecha(ts: number): string {
  const d = new Date(ts)
  const dos = (n: number): string => String(n).padStart(2, '0')
  return `${d.getFullYear()}${dos(d.getMonth() + 1)}${dos(d.getDate())}-${dos(d.getHours())}${dos(d.getMinutes())}${dos(d.getSeconds())}`
}

/** `archivos/<contacto>/<fecha>-<nombre>`, never outside Arcan's folder whatever WhatsApp sends. */
export async function guardarArchivo(
  duenoId: string,
  mensajeId: string,
  ts: number,
  nombre: string | null,
  mime: string | null,
  datos: Buffer
): Promise<string> {
  const carpeta = join(carpetaArchivos(), limpio(duenoId, 80) || 'sin-contacto')
  await mkdir(carpeta, { recursive: true })
  const original = nombre ? limpio(nombre, 80) : ''
  const extension = EXTENSIONES[(mime ?? '').split(';')[0].trim()] ?? (extname(original) || '.bin')
  const base = original ? original.slice(0, original.length - extname(original).length) : ''
  const sufijo = limpio(mensajeId, 200).slice(-8)
  const ruta = join(
    carpeta,
    `${fecha(ts)}-${base || sufijo}${base ? `-${sufijo}` : ''}${extension}`
  )
  await writeFile(ruta, datos)
  return ruta
}

/** Only files Arcan itself saved can be opened or shown. */
export function dentroDeArchivos(ruta: string): boolean {
  const relativa = relative(carpetaArchivos(), ruta)
  return relativa !== '' && !relativa.startsWith('..') && !isAbsolute(relativa)
}

export async function imagenComoDataUrl(
  ruta: string,
  permitida: (ruta: string) => boolean = dentroDeArchivos
): Promise<string | null> {
  const tipo = TIPOS_IMAGEN[extname(ruta).toLowerCase()]
  if (!tipo || !permitida(ruta)) {
    return null
  }
  const info = await stat(ruta).catch(() => null)
  if (!info || info.size > MAXIMO_VISTA) {
    return null
  }
  return `data:${tipo};base64,${(await readFile(ruta)).toString('base64')}`
}
