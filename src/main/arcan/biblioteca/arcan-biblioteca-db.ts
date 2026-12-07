import { randomUUID } from 'node:crypto'
import { basename } from 'node:path'
import {
  APARTADOS_BIBLIOTECA,
  type ApartadoBiblioteca,
  type ElementoBiblioteca
} from '../../../shared/arcan/arcan-biblioteca-tipos'
import type { ArcanSql, SqlFila, SqlSentencia, SqlValor } from '../datos/arcan-sql'
import { numero, texto, textoONulo } from '../datos/arcan-filas'

const ESQUEMA = [
  `CREATE TABLE IF NOT EXISTS biblioteca (
    id TEXT PRIMARY KEY, empresa_id TEXT, dueno_id TEXT, apartado TEXT NOT NULL,
    titulo TEXT NOT NULL, valor TEXT, telefono TEXT, email TEXT, enlace TEXT, notas TEXT,
    secreto TEXT, ruta TEXT, origen TEXT NOT NULL, clave TEXT, creado INTEGER NOT NULL,
    actualizado INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS biblioteca_empresa ON biblioteca (empresa_id)`,
  `CREATE INDEX IF NOT EXISTS biblioteca_dueno ON biblioteca (dueno_id)`
]

/** A stored row with what only main may see: the sealed password and the file path. */
export type FilaBiblioteca = ElementoBiblioteca & {
  secreto: string | null
  ruta: string | null
  clave: string | null
}

export type CamposBiblioteca = Pick<
  ElementoBiblioteca,
  'titulo' | 'valor' | 'telefono' | 'email' | 'enlace' | 'notas'
>

function apartadoDe(valor: SqlValor): ApartadoBiblioteca {
  return APARTADOS_BIBLIOTECA.find((a) => a === valor) ?? 'dato'
}

function aFila(f: SqlFila): FilaBiblioteca {
  const secreto = textoONulo(f.secreto)
  const ruta = textoONulo(f.ruta)
  return {
    id: texto(f.id),
    apartado: apartadoDe(f.apartado),
    empresaId: textoONulo(f.empresa_id),
    duenoId: textoONulo(f.dueno_id),
    titulo: texto(f.titulo),
    valor: textoONulo(f.valor),
    telefono: textoONulo(f.telefono),
    email: textoONulo(f.email),
    enlace: textoONulo(f.enlace),
    notas: textoONulo(f.notas),
    tieneSecreto: Boolean(secreto),
    archivo: ruta ? basename(ruta) : null,
    origen: f.origen === 'claude' ? 'claude' : 'manual',
    actualizado: numero(f.actualizado),
    secreto,
    ruta,
    clave: textoONulo(f.clave)
  }
}

export function publico({
  secreto: _s,
  ruta: _r,
  clave: _c,
  ...elemento
}: FilaBiblioteca): ElementoBiblioteca {
  return elemento
}

function marcas(n: number): string {
  return Array.from({ length: n }, () => '?').join(', ')
}

export type NuevaFila = CamposBiblioteca & {
  apartado: ApartadoBiblioteca
  empresaId: string | null
  duenoId: string | null
  secreto: string | null
  ruta: string | null
  origen: 'manual' | 'claude'
  clave: string | null
}

/** Company libraries live on this computer, next to the WhatsApp messages. */
export class BibliotecaDb {
  constructor(private readonly sql: ArcanSql) {}

  async preparar(): Promise<void> {
    await this.sql.lote(ESQUEMA.map((s) => ({ sql: s })))
  }

  /** The company's own entries plus the general ones of its contacts. */
  async listar(empresaId: string, duenoIds: readonly string[]): Promise<FilaBiblioteca[]> {
    const filas = await this.sql.consultar(
      `SELECT * FROM biblioteca WHERE empresa_id = ?${
        duenoIds.length > 0
          ? ` OR (empresa_id IS NULL AND dueno_id IN (${marcas(duenoIds.length)}))`
          : ''
      } ORDER BY apartado, titulo COLLATE NOCASE`,
      [empresaId, ...duenoIds]
    )
    return filas.map(aFila)
  }

  async fila(id: string): Promise<FilaBiblioteca | null> {
    const [f] = await this.sql.consultar('SELECT * FROM biblioteca WHERE id = ?', [id])
    return f ? aFila(f) : null
  }

  /** Every non-file entry of one owner's companies plus their general ones, to merge into. */
  async enAmbito(empresaIds: readonly string[], duenoId: string): Promise<FilaBiblioteca[]> {
    const filas = await this.sql.consultar(
      `SELECT * FROM biblioteca WHERE apartado != 'asset' AND (${
        empresaIds.length > 0 ? `empresa_id IN (${marcas(empresaIds.length)}) OR ` : ''
      }(empresa_id IS NULL AND dueno_id = ?))`,
      [...empresaIds, duenoId]
    )
    return filas.map(aFila)
  }

  sentenciaInsertar(fila: NuevaFila, ahora: number, id: string = randomUUID()): SqlSentencia {
    return {
      sql: `INSERT INTO biblioteca (id, empresa_id, dueno_id, apartado, titulo, valor, telefono,
        email, enlace, notas, secreto, ruta, origen, clave, creado, actualizado)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        fila.empresaId,
        fila.duenoId,
        fila.apartado,
        fila.titulo,
        fila.valor,
        fila.telefono,
        fila.email,
        fila.enlace,
        fila.notas,
        fila.secreto,
        fila.ruta,
        fila.origen,
        fila.clave,
        ahora,
        ahora
      ]
    }
  }

  /** `secreto` undefined keeps the stored one. */
  sentenciaActualizar(
    id: string,
    campos: CamposBiblioteca & { origen: 'manual' | 'claude'; secreto?: string | null },
    ahora: number
  ): SqlSentencia {
    const conSecreto = campos.secreto !== undefined
    return {
      sql: `UPDATE biblioteca SET titulo = ?, valor = ?, telefono = ?, email = ?, enlace = ?,
        notas = ?, origen = ?, actualizado = ?${conSecreto ? ', secreto = ?' : ''} WHERE id = ?`,
      args: [
        campos.titulo,
        campos.valor,
        campos.telefono,
        campos.email,
        campos.enlace,
        campos.notas,
        campos.origen,
        ahora,
        ...(conSecreto ? [campos.secreto ?? null] : []),
        id
      ]
    }
  }

  async lote(sentencias: SqlSentencia[]): Promise<void> {
    if (sentencias.length > 0) {
      await this.sql.lote(sentencias)
    }
  }

  async borrar(id: string): Promise<void> {
    await this.sql.ejecutar('DELETE FROM biblioteca WHERE id = ?', [id])
  }

  /** Paths of the files the company's own entries point to, for cleanup. */
  async borrarEmpresa(empresaId: string): Promise<string[]> {
    const filas = await this.sql.consultar(
      'SELECT ruta FROM biblioteca WHERE empresa_id = ? AND ruta IS NOT NULL',
      [empresaId]
    )
    await this.sql.ejecutar('DELETE FROM biblioteca WHERE empresa_id = ?', [empresaId])
    return filas.map((f) => texto(f.ruta))
  }
}
