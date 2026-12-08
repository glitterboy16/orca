import { ipcMain } from 'electron'
import { z } from 'zod'
import { lazyZodSchema } from '../../shared/schema/lazy-zod-schema'
import {
  ARCAN_INVOKE_CHANNEL,
  type ArcanMetodo,
  type ArcanMetodos,
  type ArcanRespuesta
} from '../../shared/arcan/arcan-ipc'
import { CONTACTO_ROLES, EMPRESA_ESTADOS, EMPRESA_TIPOS } from '../../shared/arcan/arcan-tipos'
import type { IpcHandleRegistrar } from '../ipc/lazy-ipc-handle-group'
import { arcanServicio, emitirEvento } from './arcan-servicio'
import { MANEJADORES_BIBLIOTECA } from './biblioteca/arcan-biblioteca-ipc'
import { olvidarEmpresaBiblioteca } from './biblioteca/arcan-biblioteca'
import { MANEJADORES_MOVIL } from './movil/arcan-movil-ipc'
import { arcanWhatsapp } from './whatsapp/arcan-whatsapp'
import {
  bovedasConNuevos,
  filasConNuevos,
  MANEJADORES_WHATSAPP
} from './whatsapp/arcan-whatsapp-ipc'

const Id = lazyZodSchema(() => z.string().min(1).max(100))
const ConId = lazyZodSchema(() => z.object({ id: Id }))
const ConBoveda = lazyZodSchema(() => z.object({ bovedaId: Id }))
const ConEmpresa = lazyZodSchema(() => z.object({ empresaId: Id }))
const Nombre = lazyZodSchema(() => z.object({ nombre: z.string().trim().min(1).max(200) }))
const Renombrar = lazyZodSchema(() =>
  z.object({ id: Id, nombre: z.string().trim().min(1).max(200) })
)
const Recordar = lazyZodSchema(() => z.object({ bovedaId: Id.nullable() }))
const NuevaTarea = lazyZodSchema(() =>
  z.object({ empresaId: Id, texto: z.string().trim().min(1).max(2000) })
)
const MarcarTarea = lazyZodSchema(() => z.object({ id: Id, hecha: z.boolean() }))
const ConDuenos = lazyZodSchema(() => z.object({ duenoIds: z.array(Id).max(200) }))
const ConDueno = lazyZodSchema(() => z.object({ duenoId: Id }))
const ConectarTurso = lazyZodSchema(() =>
  z.object({
    url: z.string().trim().min(1).max(500),
    token: z.string().trim().min(1).max(4000),
    copiarLocales: z.boolean()
  })
)

const TextoOpcional = lazyZodSchema(() => z.string().max(4000).nullable())
const EmpresaEntrada = lazyZodSchema(() =>
  z.object({
    id: Id.nullable(),
    bovedaId: Id,
    nombre: z.string().trim().min(1).max(200),
    tipo: z.enum(EMPRESA_TIPOS),
    direccion: TextoOpcional,
    estado: z.enum(EMPRESA_ESTADOS),
    notas: TextoOpcional,
    webUrl: TextoOpcional,
    tiktokUrl: TextoOpcional,
    facebookUrl: TextoOpcional,
    instagramUrl: TextoOpcional,
    contactos: z
      .array(
        z.object({
          duenoId: Id.nullable(),
          nombre: z.string().max(200),
          whatsappJid: z.string().max(100).nullable(),
          rol: z.enum(CONTACTO_ROLES)
        })
      )
      .max(50),
    alias: z.array(z.string().max(200)).max(50),
    proyectos: z
      .array(
        z.object({
          id: Id.nullable(),
          nombre: z.string().max(200),
          rutaLocal: z.string().max(1000).nullable(),
          repoUrl: z.string().max(1000).nullable()
        })
      )
      .max(50)
  })
)

type Manejadores = {
  [M in ArcanMetodo]: (params: unknown) => Promise<ArcanMetodos[M]['result']>
}

const repo = () => arcanServicio.repositorio()
// Loaded on first use: the Claude launcher pulls in the agent process stack.
const resumenes = () => import('./resumenes/arcan-resumenes')

const MANEJADORES: Manejadores = {
  'estado.obtener': () => arcanServicio.estado(),
  'estado.recordarBoveda': (p) => arcanServicio.recordarBoveda(Recordar.parse(p).bovedaId),
  'bovedas.listar': async () => {
    const r = await repo()
    return bovedasConNuevos(r, await r.listarBovedas())
  },
  'bovedas.crear': async (p) => (await repo()).crearBoveda(Nombre.parse(p).nombre),
  'bovedas.renombrar': async (p) => {
    const { id, nombre } = Renombrar.parse(p)
    await (await repo()).renombrarBoveda(id, nombre)
  },
  'empresas.listar': async (p) => {
    const r = await repo()
    return filasConNuevos(r, await r.listarEmpresas(ConBoveda.parse(p).bovedaId))
  },
  'empresas.obtener': async (p) => (await repo()).obtenerEmpresa(ConId.parse(p).id),
  'empresas.guardar': async (p) => {
    const guardada = await (await repo()).guardarEmpresa(EmpresaEntrada.parse(p))
    arcanWhatsapp.olvidarContactos()
    return guardada
  },
  'empresas.borrar': async (p) => {
    const { id } = ConId.parse(p)
    await (await repo()).borrarEmpresa(id)
    await arcanServicio.olvidarPerfil(id)
    await olvidarEmpresaBiblioteca(id)
  },
  'duenos.listar': async () => (await repo()).listarDuenos(),
  'tareas.crear': async (p) => {
    const { empresaId, texto } = NuevaTarea.parse(p)
    return (await repo()).crearTarea(empresaId, texto)
  },
  'tareas.marcar': async (p) => {
    const { id, hecha } = MarcarTarea.parse(p)
    await (await repo()).marcarTarea(id, hecha)
  },
  'tareas.borrar': async (p) => (await repo()).borrarTarea(ConId.parse(p).id),
  'tareas.pendientesBoveda': async (p) =>
    (await repo()).tareasPendientesBoveda(ConBoveda.parse(p).bovedaId),
  'ajustes.conectarTurso': (p) => {
    const { url, token, copiarLocales } = ConectarTurso.parse(p)
    return arcanServicio.conectarTurso(url, token, copiarLocales)
  },
  'ajustes.desconectarTurso': () => arcanServicio.desconectarTurso(),
  'redes.perfil': (p) => arcanServicio.perfilDeEmpresa(ConEmpresa.parse(p).empresaId),
  'redes.sesiones': (p) => arcanServicio.sesionesDeEmpresa(ConEmpresa.parse(p).empresaId),
  ...MANEJADORES_WHATSAPP,
  ...MANEJADORES_BIBLIOTECA,
  ...MANEJADORES_MOVIL,
  'resumenes.obtener': async (p) =>
    (await resumenes()).obtenerResumenes(ConDuenos.parse(p).duenoIds),
  'resumenes.actualizar': async (p) =>
    (await resumenes()).actualizarResumen(ConDueno.parse(p).duenoId)
}

const CAMBIAN_DATOS: ReadonlySet<ArcanMetodo> = new Set([
  'bovedas.crear',
  'bovedas.renombrar',
  'empresas.guardar',
  'empresas.borrar',
  'tareas.crear',
  'tareas.marcar',
  'tareas.borrar',
  'whatsapp.marcarVisto',
  'whatsapp.sincronizar',
  'resumenes.actualizar',
  'biblioteca.guardar',
  'biblioteca.borrar',
  'biblioteca.anadirArchivos'
])

function esMetodo(valor: unknown): valor is ArcanMetodo {
  return typeof valor === 'string' && Object.hasOwn(MANEJADORES, valor)
}

/** The desktop page and the phone app both come through here, so both get the same validation. */
export async function invocarArcan(
  metodo: unknown,
  params: unknown
): Promise<ArcanRespuesta<ArcanMetodo>> {
  if (!esMetodo(metodo)) {
    return { ok: false, error: 'Arcan no reconoce esa operación.' }
  }
  try {
    const valor = await MANEJADORES[metodo](params)
    if (CAMBIAN_DATOS.has(metodo)) {
      emitirEvento({ tipo: 'datos-cambiados' })
    }
    return { ok: true, valor }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { ok: false, error: 'Faltan datos o no son válidos.' }
    }
    console.warn(`[arcan] ${metodo} failed:`, error)
    return { ok: false, error: error instanceof Error ? error.message : String(error) }
  }
}

export function registerArcanHandlers(ipc: IpcHandleRegistrar = ipcMain): void {
  ipc.handle(ARCAN_INVOKE_CHANNEL, (_event, metodo: unknown, params: unknown) =>
    invocarArcan(metodo, params)
  )
}
