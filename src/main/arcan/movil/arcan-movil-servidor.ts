// The phone app's web server. It listens only on this computer (127.0.0.1); Tailscale Serve carries it
// to Angel's phone over his private network, with HTTPS. Static files are the app; /api is the API.
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { app } from 'electron'
import { atenderApi, type Respuesta, type Sitio } from './arcan-movil-rutas'

export const PUERTO_MOVIL = 47821
const MAX_CUERPO = 64 * 1024
const COOKIE = '__Host-arcan'

const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2'
}

const CABECERAS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'"
}

function carpetaWeb(): string {
  if (app.isPackaged) {
    return join(process.resourcesPath, 'arcan-movil')
  }
  const candidatas = [
    join(app.getAppPath(), 'resources', 'arcan-movil'),
    join(process.cwd(), 'resources', 'arcan-movil')
  ]
  return candidatas.find((c) => existsSync(c)) ?? candidatas[0]
}

const NOMBRE_HOST = /^([a-z0-9.-]{1,253})(?::\d{1,5})?$/i

/** Only this computer's Tailscale name or localhost: any other Host is a DNS-rebinding attempt. */
export function sitioDe(host: string | undefined, reenviado: string | undefined): Sitio | null {
  const nombre = NOMBRE_HOST.exec(host ?? '')?.[1]?.toLowerCase()
  if (nombre?.endsWith('.ts.net')) {
    return { rpId: nombre, origen: `https://${nombre}` }
  }
  if (nombre === '127.0.0.1') {
    // Tailscale Serve may rewrite Host; only a request to the bare loopback address may say where it came from.
    const original = NOMBRE_HOST.exec(reenviado ?? '')?.[1]?.toLowerCase()
    return original?.endsWith('.ts.net') ? { rpId: original, origen: `https://${original}` } : null
  }
  if (nombre === 'localhost') {
    return { rpId: 'localhost', origen: `http://${host}` }
  }
  return null
}

function leerCookie(cabecera: string | undefined): string | null {
  for (const trozo of (cabecera ?? '').split(';')) {
    const [nombre, ...resto] = trozo.trim().split('=')
    if (nombre === COOKIE) {
      return resto.join('=')
    }
  }
  return null
}

function cabeceraCookie(valor: string | null): string {
  const duracion = valor ? 30 * 24 * 3600 : 0
  return `${COOKIE}=${valor ?? ''}; Path=/; Max-Age=${duracion}; HttpOnly; Secure; SameSite=Lax`
}

function enviar(res: ServerResponse, estado: number, cuerpo: Buffer | string, tipo: string): void {
  res.writeHead(estado, { ...CABECERAS, 'Content-Type': tipo, 'Cache-Control': 'no-cache' })
  res.end(cuerpo)
}

function leerCuerpo(req: IncomingMessage): Promise<unknown> {
  return new Promise((resolver, rechazar) => {
    const trozos: Buffer[] = []
    let largo = 0
    req.on('data', (trozo: Buffer) => {
      largo += trozo.length
      if (largo > MAX_CUERPO) {
        rechazar(new Error('demasiado grande'))
        req.destroy()
        return
      }
      trozos.push(trozo)
    })
    req.on('end', () => {
      try {
        resolver(largo ? JSON.parse(Buffer.concat(trozos).toString('utf8')) : {})
      } catch {
        rechazar(new Error('no es JSON'))
      }
    })
    req.on('error', rechazar)
  })
}

async function servirArchivo(res: ServerResponse, ruta: string): Promise<void> {
  const raiz = resolve(carpetaWeb())
  const pedida = ruta === '/' ? '/index.html' : decodeURIComponent(ruta)
  const archivo = resolve(raiz, `.${pedida}`)
  const tipo = TIPOS[extname(archivo)]
  if (!archivo.startsWith(raiz + sep) || !tipo) {
    enviar(res, 404, 'No existe.', 'text/plain; charset=utf-8')
    return
  }
  const contenido = await readFile(archivo).catch(() => null)
  if (contenido) {
    enviar(res, 200, contenido, tipo)
  } else {
    enviar(res, 404, 'No existe.', 'text/plain; charset=utf-8')
  }
}

const unaCabecera = (valor: string | string[] | undefined): string | undefined =>
  Array.isArray(valor) ? valor[0] : valor

async function atender(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const sitio = sitioDe(req.headers.host, unaCabecera(req.headers['x-forwarded-host']))
  if (!sitio) {
    enviar(res, 421, 'Dirección no reconocida.', 'text/plain; charset=utf-8')
    return
  }
  const ruta = new URL(req.url ?? '/', 'http://x').pathname
  const metodo = req.method ?? 'GET'
  if (!ruta.startsWith('/api/')) {
    if (metodo !== 'GET' && metodo !== 'HEAD') {
      enviar(res, 405, 'No.', 'text/plain; charset=utf-8')
      return
    }
    await servirArchivo(res, ruta)
    return
  }
  let respuesta: Respuesta
  if (metodo === 'POST' && req.headers.origin !== sitio.origen) {
    respuesta = { estado: 403, json: { error: 'Origen no permitido.' } }
  } else if (metodo === 'POST' && !req.headers['content-type']?.startsWith('application/json')) {
    respuesta = { estado: 415, json: { error: 'Solo JSON.' } }
  } else {
    const cuerpo = metodo === 'POST' ? await leerCuerpo(req) : {}
    const cookie = leerCookie(req.headers.cookie)
    respuesta = await atenderApi({ metodo, ruta, sitio, cookie, cuerpo })
  }
  const cabeceras: Record<string, string> = {
    ...CABECERAS,
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  }
  if (respuesta.cookie !== undefined) {
    cabeceras['Set-Cookie'] = cabeceraCookie(respuesta.cookie)
  }
  res.writeHead(respuesta.estado, cabeceras)
  res.end(JSON.stringify(respuesta.json))
}

class ServidorMovil {
  private servidor: Server | null = null
  error: string | null = null

  get escuchando(): boolean {
    return Boolean(this.servidor?.listening)
  }

  encender(): Promise<void> {
    if (this.servidor) {
      return Promise.resolve()
    }
    const servidor = createServer((req, res) => {
      atender(req, res).catch(() => {
        if (!res.headersSent) {
          enviar(res, 400, 'Petición no válida.', 'text/plain; charset=utf-8')
        } else {
          res.end()
        }
      })
    })
    this.servidor = servidor
    return new Promise((resolver) => {
      servidor.once('error', (error: NodeJS.ErrnoException) => {
        this.error =
          error.code === 'EADDRINUSE'
            ? `El puerto ${PUERTO_MOVIL} lo está usando otro programa.`
            : error.message
        this.servidor = null
        resolver()
      })
      servidor.listen(PUERTO_MOVIL, '127.0.0.1', () => {
        this.error = null
        resolver()
      })
    })
  }

  apagar(): Promise<void> {
    const servidor = this.servidor
    this.servidor = null
    if (!servidor) {
      return Promise.resolve()
    }
    return new Promise((resolver) => {
      servidor.close(() => resolver())
      servidor.closeAllConnections()
    })
  }
}

export const servidorMovil = new ServidorMovil()
