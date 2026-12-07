// Electron-free: shared by the Arcan SQLite worker and its client.
import type { SqlFila, SqlSentencia, SqlValor } from './arcan-sql'

export type ArcanDbOrden =
  | { op: 'consultar'; sql: string; args: SqlValor[] }
  | { op: 'lote'; sentencias: SqlSentencia[] }
  | { op: 'cerrar' }

export type ArcanDbPeticion = {
  id: number
  /** The database file; the worker keeps one connection per path. */
  ruta: string
  orden: ArcanDbOrden
}

export type ArcanDbRespuesta =
  | { id: number; ok: true; filas: SqlFila[] }
  | { id: number; ok: false; error: string }
