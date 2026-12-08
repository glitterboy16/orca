// Ajustes → "Acceso desde el móvil": the admin credentials, the server switch, Tailscale and Face ID devices.
import { shell } from 'electron'
import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import type { ArcanMetodos } from '../../../shared/arcan/arcan-ipc'
import type { MovilEstado } from '../../../shared/arcan/arcan-movil-tipos'
import { accesoMovil } from './arcan-movil-acceso'
import { PUERTO_MOVIL, servidorMovil } from './arcan-movil-servidor'
import { estadoTailscale, publicarEnTailscale } from './arcan-movil-tailscale'

const Activar = lazyZodSchema(() => z.object({ activo: z.boolean() }))
const Credenciales = lazyZodSchema(() =>
  z.object({
    usuario: z.string().trim().min(3).max(100),
    clave: z.string().min(8).max(500)
  })
)
const ConId = lazyZodSchema(() => z.object({ id: z.string().min(1).max(2000) }))

async function estadoMovil(): Promise<MovilEstado> {
  const { activo, usuario, llaves } = await accesoMovil.publico()
  return {
    activo,
    escuchando: servidorMovil.escuchando,
    puerto: PUERTO_MOVIL,
    error: servidorMovil.error,
    usuario,
    llaves,
    bloqueadaMinutos: accesoMovil.minutosBloqueada(),
    tailscale: await estadoTailscale(PUERTO_MOVIL)
  }
}

export async function arrancarMovilSiActivo(): Promise<void> {
  if ((await accesoMovil.publico()).activo && (await accesoMovil.configurado())) {
    await servidorMovil.encender()
  }
}

type Metodo =
  | 'movil.estado'
  | 'movil.activar'
  | 'movil.credenciales'
  | 'movil.quitarLlave'
  | 'movil.publicar'

export const MANEJADORES_MOVIL: {
  [M in Metodo]: (params: unknown) => Promise<ArcanMetodos[M]['result']>
} = {
  'movil.estado': () => estadoMovil(),
  'movil.activar': async (p) => {
    const { activo } = Activar.parse(p)
    if (activo && !(await accesoMovil.configurado())) {
      throw new Error('Pon primero un usuario y una contraseña.')
    }
    await accesoMovil.activar(activo)
    await (activo ? servidorMovil.encender() : servidorMovil.apagar())
    return estadoMovil()
  },
  'movil.credenciales': async (p) => {
    const { usuario, clave } = Credenciales.parse(p)
    await accesoMovil.ponerCredenciales(usuario, clave)
    return estadoMovil()
  },
  'movil.quitarLlave': async (p) => {
    await accesoMovil.quitarLlave(ConId.parse(p).id)
    return estadoMovil()
  },
  'movil.publicar': async () => {
    const aviso = await publicarEnTailscale(PUERTO_MOVIL)
    if (aviso) {
      await shell.openExternal(aviso)
    }
    return { estado: await estadoMovil(), aviso }
  }
}
