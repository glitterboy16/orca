import { randomUUID } from 'node:crypto'
import { copyFile, mkdir, rm, stat } from 'node:fs/promises'
import { basename, extname, isAbsolute, join, relative } from 'node:path'
import { BrowserWindow, clipboard, dialog } from 'electron'
import type {
  ElementoBiblioteca,
  ElementoEntrada
} from '../../../shared/arcan/arcan-biblioteca-tipos'
import { ElectronSecretStore } from '../../host/electron-secret-store'
import { arcanServicio, carpetaArcan } from '../arcan-servicio'
import { baseLocal } from '../datos/arcan-local'
import type { SqlSentencia } from '../datos/arcan-sql'
import { limpio } from '../whatsapp/arcan-whatsapp-archivos'
import { publico, type FilaBiblioteca } from './arcan-biblioteca-db'

const MAXIMO_ARCHIVO = 200 * 1024 * 1024
const BORRAR_PORTAPAPELES = 45_000

const biblioteca = async () => (await baseLocal()).biblioteca

export function carpetaBiblioteca(): string {
  return join(carpetaArcan(), 'biblioteca')
}

export function dentroDeBiblioteca(ruta: string): boolean {
  const relativa = relative(carpetaBiblioteca(), ruta)
  return relativa !== '' && !relativa.startsWith('..') && !isAbsolute(relativa)
}

/** Sealed with the Windows user's key: only this account on this computer can read it back. */
export function sellar(secreto: string): string {
  const almacen = new ElectronSecretStore()
  if (!almacen.isEncryptionAvailable() || almacen.describeProtectionGap() !== null) {
    throw new Error(
      'Este ordenador no deja cifrar ahora mismo, así que la contraseña no se ha guardado.'
    )
  }
  return almacen.encryptString(secreto).toString('base64')
}

function abrirSello(sellado: string): string {
  return new ElectronSecretStore().decryptString(Buffer.from(sellado, 'base64'))
}

async function contactosDe(empresaId: string): Promise<string[]> {
  const empresa = await (await arcanServicio.repositorio()).obtenerEmpresa(empresaId)
  if (!empresa) {
    throw new Error('Esa empresa ya no existe.')
  }
  return empresa.contactos.map((c) => c.duenoId)
}

export async function listarBiblioteca(empresaId: string): Promise<ElementoBiblioteca[]> {
  const filas = await (await biblioteca()).listar(empresaId, await contactosDe(empresaId))
  return filas.map(publico)
}

/** An entry the company may touch: its own, or a general one of its contacts. */
async function filaDe(id: string, empresaId: string): Promise<FilaBiblioteca> {
  const fila = await (await biblioteca()).fila(id)
  const propia =
    fila &&
    (fila.empresaId === empresaId ||
      (fila.empresaId === null &&
        fila.duenoId !== null &&
        (await contactosDe(empresaId)).includes(fila.duenoId)))
  if (!fila || !propia) {
    throw new Error('Esa entrada ya no está en la biblioteca.')
  }
  return fila
}

export async function guardarElemento(entrada: ElementoEntrada): Promise<{ id: string }> {
  const db = await biblioteca()
  const campos = {
    titulo: entrada.titulo,
    valor: entrada.valor,
    telefono: entrada.telefono,
    email: entrada.email,
    enlace: entrada.enlace,
    notas: entrada.notas
  }
  const secreto =
    entrada.apartado !== 'credencial' || entrada.secreto === undefined
      ? undefined
      : entrada.secreto
        ? sellar(entrada.secreto)
        : null
  const ahora = Date.now()
  if (entrada.id) {
    await filaDe(entrada.id, entrada.empresaId)
    // Editing by hand takes the entry away from Claude for good.
    await db.lote([
      db.sentenciaActualizar(entrada.id, { ...campos, origen: 'manual', secreto }, ahora)
    ])
    return { id: entrada.id }
  }
  const id = randomUUID()
  await db.lote([
    db.sentenciaInsertar(
      {
        ...campos,
        apartado: entrada.apartado,
        empresaId: entrada.empresaId,
        duenoId: null,
        secreto: secreto ?? null,
        ruta: null,
        origen: 'manual',
        clave: null
      },
      ahora,
      id
    )
  ])
  return { id }
}

export async function borrarElemento(id: string, empresaId: string): Promise<void> {
  const fila = await filaDe(id, empresaId)
  await (await biblioteca()).borrar(id)
  if (fila.ruta && dentroDeBiblioteca(fila.ruta)) {
    await rm(fila.ruta, { force: true })
  }
}

export async function revelarSecreto(id: string, empresaId: string): Promise<string> {
  const fila = await filaDe(id, empresaId)
  if (!fila.secreto) {
    throw new Error('Esa credencial no tiene contraseña guardada.')
  }
  return abrirSello(fila.secreto)
}

/** Copies the password and wipes the clipboard a little later if it still holds it. */
export async function copiarSecreto(id: string, empresaId: string): Promise<void> {
  const secreto = await revelarSecreto(id, empresaId)
  await clipboard.writeText(secreto)
  setTimeout(() => {
    void Promise.resolve(clipboard.readText()).then((actual) => {
      if (actual === secreto) {
        clipboard.clear()
      }
    })
  }, BORRAR_PORTAPAPELES)
}

export async function rutaDeAsset(id: string, empresaId: string): Promise<string> {
  const fila = await filaDe(id, empresaId)
  if (!fila.ruta || !dentroDeBiblioteca(fila.ruta)) {
    throw new Error('Ese archivo ya no está en la biblioteca.')
  }
  return fila.ruta
}

/** Copies the files Angel picks into the company's library folder. */
export async function anadirArchivos(empresaId: string): Promise<number> {
  await contactosDe(empresaId)
  const ventana = BrowserWindow.getFocusedWindow()
  const properties: ('openFile' | 'multiSelections')[] = ['openFile', 'multiSelections']
  const opciones = { title: 'Añadir a la biblioteca', properties }
  const eleccion = ventana
    ? await dialog.showOpenDialog(ventana, opciones)
    : await dialog.showOpenDialog(opciones)
  if (eleccion.canceled || eleccion.filePaths.length === 0) {
    return 0
  }
  const carpeta = join(carpetaBiblioteca(), limpio(empresaId, 80) || 'sin-empresa')
  await mkdir(carpeta, { recursive: true })
  const db = await biblioteca()
  const ahora = Date.now()
  const sentencias: SqlSentencia[] = []
  for (const origen of eleccion.filePaths) {
    const info = await stat(origen).catch(() => null)
    if (!info?.isFile() || info.size > MAXIMO_ARCHIVO) {
      continue
    }
    const extension = extname(origen).toLowerCase().slice(0, 12)
    const base = limpio(basename(origen, extname(origen)), 80) || 'archivo'
    const destino = join(carpeta, `${base}-${randomUUID().slice(0, 8)}${extension}`)
    await copyFile(origen, destino)
    sentencias.push(
      db.sentenciaInsertar(
        {
          apartado: 'asset',
          empresaId,
          duenoId: null,
          titulo: basename(origen).slice(0, 200),
          valor: null,
          telefono: null,
          email: null,
          enlace: null,
          notas: null,
          secreto: null,
          ruta: destino,
          origen: 'manual',
          clave: null
        },
        ahora
      )
    )
  }
  await db.lote(sentencias)
  return sentencias.length
}

export async function olvidarEmpresaBiblioteca(empresaId: string): Promise<void> {
  const rutas = await (await biblioteca()).borrarEmpresa(empresaId)
  await Promise.all(
    rutas.filter(dentroDeBiblioteca).map((ruta) => rm(ruta, { force: true }).catch(() => undefined))
  )
}
