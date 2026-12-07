import { DatabaseSync, type SQLOutputValue } from 'node:sqlite'
import type { ArcanSql, SqlFila, SqlValor } from './arcan-sql'

function valor(v: SQLOutputValue): SqlValor {
  return typeof v === 'bigint' ? Number(v) : v instanceof Uint8Array ? null : v
}

/** An in-memory ArcanSql for tests, same SQLite dialect as the local file. */
export function sqlEnMemoria(): ArcanSql {
  const db = new DatabaseSync(':memory:')
  const consultar = async (sql: string, args: readonly SqlValor[] = []): Promise<SqlFila[]> =>
    db
      .prepare(sql)
      .all(...args)
      .map((f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, valor(v)])))
  return {
    consultar,
    ejecutar: async (sql, args) => {
      await consultar(sql, args)
    },
    lote: async (sentencias) => {
      db.exec('BEGIN')
      try {
        for (const s of sentencias) {
          db.prepare(s.sql).run(...(s.args ?? []))
        }
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    cerrar: async () => db.close()
  }
}
