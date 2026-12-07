import type { ArcanSql, SqlFila, SqlSentencia } from './arcan-sql'
import { TABLAS_DATOS } from './arcan-esquema'

export type VolcadoArcan = { tabla: string; filas: SqlFila[] }[]

/** Every row of every Arcan table, for copying to another store. */
export function volcarDatos(sql: ArcanSql): Promise<VolcadoArcan> {
  return Promise.all(
    TABLAS_DATOS.map(async (tabla) => ({
      tabla,
      filas: await sql.consultar(`SELECT * FROM ${tabla}`)
    }))
  )
}

/** Adds rows from another store; rows whose key already exists are kept as they are. */
export async function importarDatos(sql: ArcanSql, volcado: VolcadoArcan): Promise<void> {
  const lote: SqlSentencia[] = []
  for (const { tabla, filas } of volcado) {
    for (const fila of filas) {
      const columnas = Object.keys(fila)
      lote.push({
        sql: `INSERT OR IGNORE INTO ${tabla} (${columnas.join(', ')}) VALUES (${columnas
          .map(() => '?')
          .join(', ')})`,
        args: columnas.map((c) => fila[c] ?? null)
      })
    }
  }
  await sql.lote(lote)
}
