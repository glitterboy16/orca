import { shell } from 'electron'
import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import type { ArcanMetodo, ArcanMetodos } from '../../../shared/arcan/arcan-ipc'
import type { BovedaResumen, EmpresaFila } from '../../../shared/arcan/arcan-tipos'
import type { ArcanRepositorio } from '../datos/arcan-repositorio'
import { dentroDeArchivos, imagenComoDataUrl, sePuedeAbrir } from './arcan-whatsapp-archivos'
import { arcanWhatsapp } from './arcan-whatsapp'

type MetodoWhatsapp = Extract<ArcanMetodo, `whatsapp.${string}`>

type ManejadoresWhatsapp = {
  [M in MetodoWhatsapp]: (params: unknown) => Promise<ArcanMetodos[M]['result']>
}

const Id = lazyZodSchema(() => z.string().min(1).max(300))
const ConId = lazyZodSchema(() => z.object({ id: Id }))
const ConDuenos = lazyZodSchema(() => z.object({ duenoIds: z.array(Id).max(200) }))
const Visible = lazyZodSchema(() => z.object({ visible: z.boolean() }))
const Ajustes = lazyZodSchema(() => z.object({ medios: z.boolean(), notasVoz: z.boolean() }))
const PedirMensajes = lazyZodSchema(() =>
  z.object({ duenoId: Id, limite: z.number().int().min(1).max(5000) })
)
const AbrirArchivo = lazyZodSchema(() => z.object({ id: Id, enCarpeta: z.boolean() }))

const db = () => arcanWhatsapp.baseDatos()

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
    (await db()).marcarVisto(ConDuenos.parse(p).duenoIds, Date.now())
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
