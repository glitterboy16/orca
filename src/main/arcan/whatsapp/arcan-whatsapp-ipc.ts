import { shell } from 'electron'
import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import type { ArcanMetodo, ArcanMetodos } from '../../../shared/arcan/arcan-ipc'
import type { BovedaResumen, EmpresaFila } from '../../../shared/arcan/arcan-tipos'
import type { NuevosEmpresa } from '../../../shared/arcan/arcan-whatsapp-tipos'
import { arcanServicio } from '../arcan-servicio'
import type { ArcanRepositorio } from '../datos/arcan-repositorio'
import { dentroDeArchivos, imagenComoDataUrl, sePuedeAbrir } from './arcan-whatsapp-archivos'
import { arcanWhatsapp } from './arcan-whatsapp'
import { repasar } from './arcan-whatsapp-repaso'

type MetodoWhatsapp = Extract<ArcanMetodo, `whatsapp.${string}`>

type ManejadoresWhatsapp = {
  [M in MetodoWhatsapp]: (params: unknown) => Promise<ArcanMetodos[M]['result']>
}

const Id = lazyZodSchema(() => z.string().min(1).max(300))
const ConId = lazyZodSchema(() => z.object({ id: Id }))
const ConDuenos = lazyZodSchema(() => z.object({ duenoIds: z.array(Id).max(200) }))
const ConBoveda = lazyZodSchema(() => z.object({ bovedaId: Id }))
const Sincronizar = lazyZodSchema(() => z.object({ duenoIds: z.array(Id).max(200).nullable() }))
const Visible = lazyZodSchema(() => z.object({ visible: z.boolean() }))
const Ajustes = lazyZodSchema(() =>
  z.object({
    medios: z.boolean(),
    notasVoz: z.boolean(),
    guardarSiContiene: z.string().max(300),
    abrirAlEncender: z.boolean()
  })
)
const PedirMensajes = lazyZodSchema(() =>
  z.object({ duenoId: Id, limite: z.number().int().min(1).max(5000) })
)
const AbrirArchivo = lazyZodSchema(() => z.object({ id: Id, enCarpeta: z.boolean() }))

const db = () => arcanWhatsapp.baseDatos()

async function nuevosDeBoveda(bovedaId: string): Promise<NuevosEmpresa[]> {
  const base = await db()
  const nuevos = await base.nuevosPorDueno()
  const contactos = (await (await arcanServicio.repositorio()).contactosDeEmpresas()).filter(
    (c) => c.bovedaId === bovedaId && (nuevos.get(c.duenoId) ?? 0) > 0
  )
  const ultimos = new Map(
    (await base.ultimosRecibidos([...new Set(contactos.map((c) => c.duenoId))])).map((m) => [
      m.duenoId,
      m
    ])
  )
  const porEmpresa = new Map<string, NuevosEmpresa>()
  for (const c of contactos) {
    const ultimo = ultimos.get(c.duenoId)
    if (!ultimo) {
      continue
    }
    const previo = porEmpresa.get(c.empresaId)
    porEmpresa.set(c.empresaId, {
      empresaId: c.empresaId,
      nuevos: (previo?.nuevos ?? 0) + (nuevos.get(c.duenoId) ?? 0),
      ultimo: previo && previo.ultimo.ts > ultimo.ts ? previo.ultimo : ultimo
    })
  }
  return [...porEmpresa.values()].toSorted((a, b) => b.ultimo.ts - a.ultimo.ts)
}

async function rutaDe(id: string): Promise<string> {
  const mensaje = await (await db()).mensaje(id)
  if (!mensaje?.archivoRuta || !dentroDeArchivos(mensaje.archivoRuta)) {
    throw new Error('Ese archivo no se guardó en este ordenador.')
  }
  return mensaje.archivoRuta
}

export const MANEJADORES_WHATSAPP: ManejadoresWhatsapp = {
  'whatsapp.estado': () => arcanWhatsapp.estado(),
  'whatsapp.conectar': () => arcanWhatsapp.conectar(),
  'whatsapp.desconectar': () => arcanWhatsapp.desconectar(),
  'whatsapp.ventana': (p) => arcanWhatsapp.ventanaVisible(Visible.parse(p).visible),
  'whatsapp.ajustes': (p) => arcanWhatsapp.cambiarAjustes(Ajustes.parse(p)),
  'whatsapp.renovarQr': () => arcanWhatsapp.renovarQr(),
  'whatsapp.repasar': async () => {
    if (!arcanWhatsapp.conectado()) {
      throw new Error('WhatsApp no está conectado. Vincúlalo primero.')
    }
    // A review can take minutes: it runs on and the panel follows its progress.
    repasar().catch((error: unknown) => console.warn('[arcan] Review failed:', error))
    return arcanWhatsapp.estado()
  },
  'whatsapp.mensajes': async (p) => {
    const { duenoId, limite } = PedirMensajes.parse(p)
    return (await db()).listar(duenoId, null, limite)
  },
  'whatsapp.archivos': async (p) => (await db()).archivos(ConDuenos.parse(p).duenoIds),
  'whatsapp.imagen': async (p) => {
    const mensaje = await (await db()).mensaje(ConId.parse(p).id)
    return mensaje?.archivoRuta ? imagenComoDataUrl(mensaje.archivoRuta) : null
  },
  'whatsapp.abrirArchivo': async (p) => {
    const { id, enCarpeta } = AbrirArchivo.parse(p)
    const ruta = await rutaDe(id)
    if (enCarpeta) {
      shell.showItemInFolder(ruta)
      return
    }
    if (!sePuedeAbrir(ruta)) {
      throw new Error('Por seguridad Arcan no abre este tipo de archivo. Míralo en su carpeta.')
    }
    const fallo = await shell.openPath(ruta)
    if (fallo) {
      throw new Error(`No se ha podido abrir: ${fallo}`)
    }
  },
  'whatsapp.marcarVisto': async (p) =>
    (await db()).marcarVisto(ConDuenos.parse(p).duenoIds, Date.now()),
  'whatsapp.nuevosBoveda': (p) => nuevosDeBoveda(ConBoveda.parse(p).bovedaId),
  'whatsapp.chats': () => arcanWhatsapp.chats(),
  'whatsapp.sincronizar': (p) => arcanWhatsapp.sincronizar(Sincronizar.parse(p).duenoIds)
}

/** Companies with unseen messages from any of their contacts, keyed to their vault. */
async function empresasConNuevos(repo: ArcanRepositorio): Promise<Map<string, string>> {
  const nuevos = await (await db()).nuevosPorDueno()
  if (nuevos.size === 0) {
    return new Map()
  }
  const contactos = await repo.contactosDeEmpresas()
  return new Map(
    contactos.filter((c) => (nuevos.get(c.duenoId) ?? 0) > 0).map((c) => [c.empresaId, c.bovedaId])
  )
}

export async function bovedasConNuevos(
  repo: ArcanRepositorio,
  bovedas: BovedaResumen[]
): Promise<BovedaResumen[]> {
  const empresas = await empresasConNuevos(repo).catch(() => new Map<string, string>())
  const porBoveda = new Map<string, number>()
  for (const bovedaId of empresas.values()) {
    porBoveda.set(bovedaId, (porBoveda.get(bovedaId) ?? 0) + 1)
  }
  return bovedas.map((b) => ({ ...b, conMensajesNuevos: porBoveda.get(b.id) ?? 0 }))
}

export async function filasConNuevos(
  repo: ArcanRepositorio,
  filas: EmpresaFila[]
): Promise<EmpresaFila[]> {
  const empresas = await empresasConNuevos(repo).catch(() => new Map<string, string>())
  return filas.map((f) => ({ ...f, mensajesNuevos: empresas.has(f.id) }))
}
