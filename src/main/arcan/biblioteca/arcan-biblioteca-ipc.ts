import { shell } from 'electron'
import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import type { ArcanMetodo, ArcanMetodos } from '../../../shared/arcan/arcan-ipc'
import { imagenComoDataUrl, sePuedeAbrir } from '../whatsapp/arcan-whatsapp-archivos'
import {
  anadirArchivos,
  borrarElemento,
  copiarSecreto,
  dentroDeBiblioteca,
  guardarElemento,
  listarBiblioteca,
  revelarSecreto,
  rutaDeAsset
} from './arcan-biblioteca'

type MetodoBiblioteca = Extract<ArcanMetodo, `biblioteca.${string}`>

type ManejadoresBiblioteca = {
  [M in MetodoBiblioteca]: (params: unknown) => Promise<ArcanMetodos[M]['result']>
}

const Id = lazyZodSchema(() => z.string().min(1).max(100))
const ConEmpresa = lazyZodSchema(() => z.object({ empresaId: Id }))
const DeEmpresa = lazyZodSchema(() => z.object({ id: Id, empresaId: Id }))
const Abrir = lazyZodSchema(() => z.object({ id: Id, empresaId: Id, enCarpeta: z.boolean() }))
const Opcional = (maximo: number) =>
  z
    .string()
    .max(maximo)
    .nullable()
    .transform((t) => t?.trim() || null)
const Entrada = lazyZodSchema(() =>
  z.object({
    id: Id.nullable(),
    apartado: z.enum(['contacto', 'credencial', 'dato']),
    empresaId: Id,
    titulo: z.string().trim().min(1).max(200),
    valor: Opcional(4000),
    telefono: Opcional(60),
    email: Opcional(300),
    enlace: Opcional(2000),
    notas: Opcional(4000),
    secreto: z.string().max(2000).nullable().optional()
  })
)

export const MANEJADORES_BIBLIOTECA: ManejadoresBiblioteca = {
  'biblioteca.listar': async (p) => listarBiblioteca(ConEmpresa.parse(p).empresaId),
  'biblioteca.guardar': async (p) => guardarElemento(Entrada.parse(p)),
  'biblioteca.borrar': async (p) => {
    const { id, empresaId } = DeEmpresa.parse(p)
    await borrarElemento(id, empresaId)
  },
  'biblioteca.revelar': async (p) => {
    const { id, empresaId } = DeEmpresa.parse(p)
    return revelarSecreto(id, empresaId)
  },
  'biblioteca.copiar': async (p) => {
    const { id, empresaId } = DeEmpresa.parse(p)
    await copiarSecreto(id, empresaId)
  },
  'biblioteca.anadirArchivos': async (p) => anadirArchivos(ConEmpresa.parse(p).empresaId),
  'biblioteca.abrir': async (p) => {
    const { id, empresaId, enCarpeta } = Abrir.parse(p)
    const ruta = await rutaDeAsset(id, empresaId)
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
  'biblioteca.imagen': async (p) => {
    const { id, empresaId } = DeEmpresa.parse(p)
    return imagenComoDataUrl(await rutaDeAsset(id, empresaId), dentroDeBiblioteca)
  }
}
