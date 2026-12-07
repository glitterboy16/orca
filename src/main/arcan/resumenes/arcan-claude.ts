// Runs Claude Code once, headless (`claude -p`), with no tools: the prompt carries everything.
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { resolveCliCommandAsync } from '../../../shared/shell/command-resolution/node-cli-command-async-resolution'
import {
  claudeBackgroundArgs,
  claudeTextGenerationToolArgs
} from '../../../shared/text-generation/launch/claude-background-run-isolation'
import { spawnSourceControlAgent } from '../../text-generation/execution/source-control-agent-launch'
import { killSourceControlAgentProcess } from '../../text-generation/execution/source-control-agent-termination'

const LIMITE_MS = 4 * 60_000
const MAXIMO_SALIDA = 1024 * 1024

const ARGUMENTOS = [
  '-p',
  '--output-format',
  'text',
  ...claudeBackgroundArgs(),
  ...claudeTextGenerationToolArgs({ toolFree: true })
]
// CLIs older than the isolation flags still answer a bare `-p`.
const ARGUMENTOS_MINIMOS = ['-p', '--output-format', 'text']
const RECHAZO_DE_OPCIONES = /unknown option|argument '.*' is invalid|enterprise MCP config/i

class FalloClaude extends Error {
  constructor(
    message: string,
    readonly salidaError: string
  ) {
    super(message)
  }
}

function correr(
  binario: string,
  argumentos: string[],
  cwd: string,
  prompt: string
): Promise<string> {
  return new Promise((resolver, rechazar) => {
    const hijo = spawnSourceControlAgent({
      binary: binario,
      args: argumentos,
      cwd,
      stdinMode: 'pipe',
      useCwdForNative: true
    })
    let salida = ''
    let errores = ''
    let terminado = false
    const temporizador = setTimeout(() => {
      terminado = true
      void killSourceControlAgentProcess(hijo)
      rechazar(new Error('Claude ha tardado demasiado. Prueba otra vez en un rato.'))
    }, LIMITE_MS)
    hijo.stdout?.on('data', (trozo: Buffer) => {
      salida = (salida + trozo.toString('utf8')).slice(-MAXIMO_SALIDA)
    })
    hijo.stderr?.on('data', (trozo: Buffer) => {
      errores = (errores + trozo.toString('utf8')).slice(-20_000)
    })
    hijo.on('error', (error: Error) => {
      if (!terminado) {
        terminado = true
        clearTimeout(temporizador)
        rechazar(new FalloClaude(`No he podido lanzar Claude Code: ${error.message}`, errores))
      }
    })
    hijo.on('close', (codigo: number | null) => {
      if (terminado) {
        return
      }
      terminado = true
      clearTimeout(temporizador)
      if (codigo === 0) {
        resolver(salida)
      } else {
        const detalle = errores.trim().split('\n').at(-1) ?? ''
        rechazar(new FalloClaude(`Claude Code ha fallado (${codigo}). ${detalle}`.trim(), errores))
      }
    })
    hijo.stdin?.on?.('error', () => undefined)
    hijo.stdin?.end(prompt)
  })
}

export async function ejecutarClaude(prompt: string): Promise<string> {
  const binario = await resolveCliCommandAsync('claude')
  const cwd = await mkdtemp(join(tmpdir(), 'arcan-resumen-'))
  try {
    return await correr(binario, ARGUMENTOS, cwd, prompt)
  } catch (error) {
    if (error instanceof FalloClaude && RECHAZO_DE_OPCIONES.test(error.salidaError)) {
      return await correr(binario, ARGUMENTOS_MINIMOS, cwd, prompt)
    }
    if (
      error instanceof FalloClaude &&
      /ENOENT|not recognized|no se reconoce/i.test(error.message + error.salidaError)
    ) {
      throw new Error(
        'No encuentro Claude Code en este ordenador. Instálalo y entra con tu cuenta.'
      )
    }
    throw error
  } finally {
    await rm(cwd, { recursive: true, force: true }).catch(() => undefined)
  }
}
