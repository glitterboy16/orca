// Tailscale carries the phone app over Angel's private network. Arcan reads its state and, only when
// Angel asks, points Tailscale Serve at this one local port.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { runProcess } from '@orca/process-host'
import type { MovilTailscale } from '../../../shared/arcan/arcan-movil-tipos'

function binario(): string {
  const instalado =
    process.platform === 'win32'
      ? join(process.env.ProgramFiles ?? 'C:\\Program Files', 'Tailscale', 'tailscale.exe')
      : process.platform === 'darwin'
        ? '/Applications/Tailscale.app/Contents/MacOS/Tailscale'
        : null
  return instalado && existsSync(instalado) ? instalado : 'tailscale'
}

type Ejecucion = { salida: string; errores: string; noEsta: boolean }

/** Nonzero exits come back as output; only a binary that cannot start counts as not installed. */
async function ejecutar(args: string[], ms: number): Promise<Ejecucion> {
  try {
    const r = await runProcess({
      program: binario(),
      args,
      timeoutMs: ms,
      maxOutputBytes: 4 * 1024 * 1024
    })
    return { salida: r.stdout, errores: r.stderr, noEsta: false }
  } catch {
    return { salida: '', errores: '', noEsta: true }
  }
}

function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === 'object' && valor !== null && !Array.isArray(valor)
}

function json(texto: string): Record<string, unknown> | null {
  try {
    const valor: unknown = JSON.parse(texto)
    return esRegistro(valor) ? valor : null
  } catch {
    return null
  }
}

export async function estadoTailscale(puerto: number): Promise<MovilTailscale> {
  const estado = await ejecutar(['status', '--json'], 5_000)
  const datos = json(estado.salida)
  if (estado.noEsta || !datos) {
    return { estado: 'sin-instalar', direccion: null, publicado: false }
  }
  const yo = esRegistro(datos.Self) ? datos.Self : null
  const nombre = typeof yo?.DNSName === 'string' ? yo.DNSName.replace(/\.$/, '') : ''
  if (datos.BackendState !== 'Running' || !nombre.endsWith('.ts.net')) {
    return { estado: 'sin-sesion', direccion: null, publicado: false }
  }
  const servir = await ejecutar(['serve', 'status', '--json'], 5_000)
  return {
    estado: 'conectado',
    direccion: `https://${nombre}`,
    publicado: servir.salida.includes(`127.0.0.1:${puerto}`)
  }
}

/** Returns the Tailscale page to open when Serve still has to be enabled for the tailnet. */
export async function publicarEnTailscale(puerto: number): Promise<string | null> {
  // Without Serve enabled the command waits on that page, so a short timeout is the normal path.
  const { salida, errores } = await ejecutar(
    ['serve', '--bg', '--https=443', `http://127.0.0.1:${puerto}`],
    15_000
  )
  return /https:\/\/login\.tailscale\.com\/[\w/?=&.-]+/.exec(`${salida}\n${errores}`)?.[0] ?? null
}
