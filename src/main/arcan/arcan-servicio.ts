// Owns where Arcan's data lives (Turso, or a local SQLite file until Turso is connected) and its small config.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { app, BrowserWindow } from 'electron'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import { ElectronSecretStore } from '../host/electron-secret-store'
import type { ArcanEstado } from '../../shared/arcan/arcan-tipos'
import { ARCAN_EVENT_CHANNEL, type ArcanEvento } from '../../shared/arcan/arcan-ipc'
import { SqliteLocal } from './datos/arcan-db-worker-client'
import { ArcanRepositorio } from './datos/arcan-repositorio'
import { TursoSql, urlHttpTurso } from './datos/turso-http'

type ArcanConfig = {
  /** The token is sealed with the OS keychain (safeStorage), base64. */
  turso: { url: string; tokenSellado: string } | null
  ultimaBovedaId: string | null
}

const CONFIG_VACIA: ArcanConfig = { turso: null, ultimaBovedaId: null }

export function carpetaArcan(): string {
  return join(app.getPath('userData'), 'arcan')
}

function rutaConfig(): string {
  return join(carpetaArcan(), 'config.json')
}

export function rutaDatosLocal(): string {
  return join(carpetaArcan(), 'datos.db')
}

function mensaje(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export function emitirEvento(evento: ArcanEvento): void {
  for (const ventana of BrowserWindow.getAllWindows()) {
    if (!ventana.isDestroyed()) {
      ventana.webContents.send(ARCAN_EVENT_CHANNEL, evento)
    }
  }
}

class ArcanServicio {
  private config: ArcanConfig | null = null
  private repo: ArcanRepositorio | null = null
  private preparando: Promise<ArcanRepositorio> | null = null
  private errorTurso: string | null = null

  private async leerConfig(): Promise<ArcanConfig> {
    if (this.config) {
      return this.config
    }
    try {
      this.config = configDe(JSON.parse(await readFile(rutaConfig(), 'utf8')))
    } catch {
      this.config = { ...CONFIG_VACIA }
    }
    return this.config
  }

  private async guardarConfig(config: ArcanConfig): Promise<void> {
    this.config = config
    await mkdir(carpetaArcan(), { recursive: true })
    const temporal = `${rutaConfig()}.tmp`
    await writeFile(temporal, JSON.stringify(config, null, 2), 'utf8')
    await rename(temporal, rutaConfig())
  }

  async repositorio(): Promise<ArcanRepositorio> {
    if (this.repo) {
      return this.repo
    }
    this.preparando ??= (async () => {
      const config = await this.leerConfig()
      try {
        const sql = config.turso
          ? new TursoSql(config.turso.url, abrirToken(config.turso.tokenSellado))
          : new SqliteLocal(rutaDatosLocal())
        const repo = new ArcanRepositorio(sql)
        await repo.prepararEsquema()
        this.repo = repo
        this.errorTurso = null
        return repo
      } catch (error) {
        this.preparando = null
        if (config.turso) {
          this.errorTurso = mensaje(error)
        }
        throw error
      }
    })()
    return this.preparando
  }

  async estado(): Promise<ArcanEstado> {
    const config = await this.leerConfig()
    if (!config.turso) {
      return {
        almacen: { tipo: 'local', ruta: rutaDatosLocal() },
        ultimaBovedaId: config.ultimaBovedaId
      }
    }
    // Reconnect on demand so a fixed network clears a stale error.
    await this.repositorio().catch(() => undefined)
    return {
      almacen: { tipo: 'turso', url: config.turso.url, error: this.errorTurso },
      ultimaBovedaId: config.ultimaBovedaId
    }
  }

  async recordarBoveda(bovedaId: string | null): Promise<void> {
    const config = await this.leerConfig()
    if (config.ultimaBovedaId !== bovedaId) {
      await this.guardarConfig({ ...config, ultimaBovedaId: bovedaId })
    }
  }

  async conectarTurso(url: string, token: string, copiarLocales: boolean): Promise<ArcanEstado> {
    const almacen = new ElectronSecretStore()
    if (!almacen.isEncryptionAvailable()) {
      throw new Error('El sistema no deja cifrar el token ahora mismo, así que no se ha guardado.')
    }
    const urlLimpia = urlHttpTurso(url)
    const turso = new ArcanRepositorio(new TursoSql(urlLimpia, token.trim()))
    // Creating the schema is also the credential check.
    await turso.prepararEsquema()
    if (copiarLocales) {
      const local = new ArcanRepositorio(new SqliteLocal(rutaDatosLocal()))
      await local.prepararEsquema()
      await turso.importar(await local.volcar())
    }
    const config = await this.leerConfig()
    await this.guardarConfig({
      ...config,
      turso: {
        url: urlLimpia,
        tokenSellado: almacen.encryptString(token.trim()).toString('base64')
      }
    })
    this.repo = turso
    this.preparando = null
    this.errorTurso = null
    emitirEvento({ tipo: 'datos-cambiados' })
    return this.estado()
  }

  async desconectarTurso(): Promise<ArcanEstado> {
    const config = await this.leerConfig()
    await this.guardarConfig({ ...config, turso: null })
    this.repo = null
    this.preparando = null
    this.errorTurso = null
    emitirEvento({ tipo: 'datos-cambiados' })
    return this.estado()
  }
}

const ConfigGuardada = lazyZodSchema(() =>
  z.object({
    turso: z.object({ url: z.string(), tokenSellado: z.string() }).nullable().catch(null),
    ultimaBovedaId: z.string().nullable().catch(null)
  })
)

function configDe(datos: unknown): ArcanConfig {
  const leida = ConfigGuardada.safeParse(datos)
  return leida.success ? leida.data : { ...CONFIG_VACIA }
}

function abrirToken(sellado: string): string {
  return new ElectronSecretStore().decryptString(Buffer.from(sellado, 'base64'))
}

export const arcanServicio = new ArcanServicio()
