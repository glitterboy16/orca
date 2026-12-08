// Who may open the phone app: the admin user (only a scrypt hash of the password) and the devices that
// unlock with Face ID. Kept in arcan/movil.json on this computer; the cookie secret is sealed with the
// OS keychain. Nothing here goes to Turso.
import { randomBytes } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import type { MovilLlave } from '../../../shared/arcan/arcan-movil-tipos'
import { ElectronSecretStore } from '../../host/electron-secret-store'
import { carpetaArcan } from '../arcan-servicio'
import {
  caducidadSesion,
  claveCorrecta,
  hashClave,
  nuevaSesion,
  textosIguales
} from './arcan-movil-cripto'
import type { LlaveGuardada } from './arcan-movil-llaves'

type AccesoGuardado = {
  activo: boolean
  usuario: string | null
  claveHash: string | null
  secretoSellado: string | null
  generacion: number
  llaves: LlaveGuardada[]
}

const VACIO: AccesoGuardado = {
  activo: false,
  usuario: null,
  claveHash: null,
  secretoSellado: null,
  generacion: 1,
  llaves: []
}

const Guardado = lazyZodSchema(() =>
  z.object({
    activo: z.boolean().catch(false),
    usuario: z.string().max(100).nullable().catch(null),
    claveHash: z.string().max(300).nullable().catch(null),
    secretoSellado: z.string().max(2000).nullable().catch(null),
    generacion: z.number().int().positive().catch(1),
    llaves: z
      .array(
        z.object({
          id: z.string().max(2000),
          clave: z.object({
            kty: z.literal('EC'),
            crv: z.literal('P-256'),
            x: z.string().max(100),
            y: z.string().max(100)
          }),
          contador: z.number().int().nonnegative(),
          rpId: z.string().max(300),
          nombre: z.string().max(100),
          creada: z.number(),
          usada: z.number().nullable()
        })
      )
      .max(20)
      .catch([])
  })
)

// Five misses in a row lock the password for a while that grows with each lock; Face ID still works.
const FALLOS_SEGUIDOS = 5
const BLOQUEOS = [15, 30, 60, 120, 240, 480, 720, 1440].map((min) => min * 60_000)

const ruta = (): string => join(carpetaArcan(), 'movil.json')

class AccesoMovil {
  private datos: AccesoGuardado | null = null
  private secretoAbierto: Buffer | null = null
  private fallos = 0
  private nivel = 0
  private bloqueadaHasta = 0

  async leer(): Promise<AccesoGuardado> {
    if (!this.datos) {
      try {
        const leido = Guardado.safeParse(JSON.parse(await readFile(ruta(), 'utf8')))
        this.datos = leido.success ? leido.data : { ...VACIO }
      } catch {
        this.datos = { ...VACIO }
      }
    }
    return this.datos
  }

  private async guardar(cambios: Partial<AccesoGuardado>): Promise<AccesoGuardado> {
    const datos = { ...(await this.leer()), ...cambios }
    this.datos = datos
    await mkdir(carpetaArcan(), { recursive: true })
    await writeFile(`${ruta()}.tmp`, JSON.stringify(datos, null, 2), 'utf8')
    await rename(`${ruta()}.tmp`, ruta())
    return datos
  }

  private async secreto(): Promise<Buffer> {
    if (this.secretoAbierto) {
      return this.secretoAbierto
    }
    const almacen = new ElectronSecretStore()
    const { secretoSellado } = await this.leer()
    if (secretoSellado) {
      this.secretoAbierto = Buffer.from(
        almacen.decryptString(Buffer.from(secretoSellado, 'base64')),
        'base64'
      )
      return this.secretoAbierto
    }
    if (!almacen.isEncryptionAvailable()) {
      throw new Error('El sistema no deja cifrar ahora mismo; prueba en un momento.')
    }
    const nuevo = randomBytes(32)
    await this.guardar({
      secretoSellado: almacen.encryptString(nuevo.toString('base64')).toString('base64')
    })
    this.secretoAbierto = nuevo
    return nuevo
  }

  async configurado(): Promise<boolean> {
    const { usuario, claveHash } = await this.leer()
    return Boolean(usuario && claveHash)
  }

  async activar(activo: boolean): Promise<void> {
    await this.guardar({ activo })
  }

  /** New credentials sign every phone out; the Face ID devices stay. */
  async ponerCredenciales(usuario: string, clave: string): Promise<void> {
    const { generacion } = await this.leer()
    await this.secreto()
    await this.guardar({
      usuario: usuario.trim(),
      claveHash: await hashClave(clave),
      generacion: generacion + 1
    })
    this.fallos = 0
    this.nivel = 0
    this.bloqueadaHasta = 0
  }

  /** Minutes left on the password lock, 0 when it is accepted. */
  minutosBloqueada(): number {
    return Math.max(0, Math.ceil((this.bloqueadaHasta - Date.now()) / 60_000))
  }

  async comprobarCredenciales(usuario: string, clave: string): Promise<boolean> {
    if (this.minutosBloqueada() > 0) {
      return false
    }
    const datos = await this.leer()
    // The hash runs even for a wrong user name, so timing does not tell which one failed.
    const claveBien = await claveCorrecta(clave, datos.claveHash)
    const usuarioBien = textosIguales(
      usuario.trim().toLowerCase(),
      (datos.usuario ?? '').toLowerCase()
    )
    if (claveBien && usuarioBien && datos.usuario) {
      this.fallos = 0
      this.nivel = 0
      return true
    }
    this.fallos += 1
    if (this.fallos >= FALLOS_SEGUIDOS) {
      this.bloqueadaHasta = Date.now() + BLOQUEOS[Math.min(this.nivel, BLOQUEOS.length - 1)]
      this.nivel += 1
      this.fallos = 0
    }
    return false
  }

  async nuevaCookie(): Promise<string> {
    return nuevaSesion(await this.secreto(), (await this.leer()).generacion)
  }

  /** When this cookie's session expires, or 0 when it is not valid. */
  async caducidad(cookie: string | null): Promise<number> {
    if (!cookie || !(await this.configurado())) {
      return 0
    }
    return caducidadSesion(cookie, await this.secreto(), (await this.leer()).generacion)
  }

  async llaves(): Promise<LlaveGuardada[]> {
    return (await this.leer()).llaves
  }

  async anadirLlave(llave: LlaveGuardada): Promise<void> {
    const llaves = (await this.leer()).llaves.filter((l) => l.id !== llave.id)
    if (llaves.length >= 20) {
      throw new Error('Ya hay 20 dispositivos con Face ID; quita alguno antes.')
    }
    await this.guardar({ llaves: [...llaves, llave] })
  }

  async usarLlave(id: string, contador: number): Promise<void> {
    const llaves = (await this.leer()).llaves.map((l) =>
      l.id === id ? { ...l, contador, usada: Date.now() } : l
    )
    await this.guardar({ llaves })
  }

  async quitarLlave(id: string): Promise<void> {
    await this.guardar({ llaves: (await this.leer()).llaves.filter((l) => l.id !== id) })
  }

  async publico(): Promise<{ activo: boolean; usuario: string | null; llaves: MovilLlave[] }> {
    const { activo, usuario, llaves } = await this.leer()
    return {
      activo,
      usuario,
      llaves: llaves.map(({ id, nombre, creada, usada }) => ({ id, nombre, creada, usada }))
    }
  }
}

export const accesoMovil = new AccesoMovil()
