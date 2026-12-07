// Arcan's SQLite worker: every local Arcan database runs its SQL here, off the main thread.
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync, type SQLOutputValue } from 'node:sqlite'
import { parentPort } from 'node:worker_threads'
import { installWorkerSendLedger } from '../../worker-threads/worker-send-ledger'
import type { SqlFila, SqlValor } from './arcan-sql'
import type { ArcanDbPeticion, ArcanDbRespuesta } from './arcan-db-worker-protocol'

installWorkerSendLedger('arcan-db')

const abiertas = new Map<string, DatabaseSync>()

function abrir(ruta: string): DatabaseSync {
  let db = abiertas.get(ruta)
  if (!db) {
    mkdirSync(dirname(ruta), { recursive: true })
    db = new DatabaseSync(ruta)
    db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;')
    abiertas.set(ruta, db)
  }
  return db
}

function aValor(v: SQLOutputValue): SqlValor {
  if (typeof v === 'bigint') {
    return Number(v)
  }
  return v instanceof Uint8Array ? null : v
}

function consultar(db: DatabaseSync, sql: string, args: readonly SqlValor[]): SqlFila[] {
  return db
    .prepare(sql)
    .all(...args)
    .map((fila) => Object.fromEntries(Object.entries(fila).map(([k, v]) => [k, aValor(v)])))
}

/** Exported for tests, which run it in process. */
export function atenderPeticion(peticion: ArcanDbPeticion): ArcanDbRespuesta {
  const { orden } = peticion
  try {
    if (orden.op === 'cerrar') {
      abiertas.get(peticion.ruta)?.close()
      abiertas.delete(peticion.ruta)
      return { id: peticion.id, ok: true, filas: [] }
    }
    const db = abrir(peticion.ruta)
    if (orden.op === 'consultar') {
      return { id: peticion.id, ok: true, filas: consultar(db, orden.sql, orden.args) }
    }
    db.exec('BEGIN')
    try {
      for (const s of orden.sentencias) {
        db.prepare(s.sql).run(...(s.args ?? []))
      }
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
    return { id: peticion.id, ok: true, filas: [] }
  } catch (error) {
    return {
      id: peticion.id,
      ok: false,
      error: error instanceof Error ? error.message : String(error)
    }
  }
}

export function cerrarTodas(): void {
  for (const db of abiertas.values()) {
    db.close()
  }
  abiertas.clear()
}

const port = parentPort
if (port) {
  port.on('message', (peticion: ArcanDbPeticion) => {
    port.postMessage(atenderPeticion(peticion))
  })
  port.on('close', cerrarTodas)
}
