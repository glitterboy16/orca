// The one Arcan SQLite worker: started on first use, released when idle.
import { spawnWorkerThread } from '../../worker-threads/worker-thread-spawn'
import {
  currentWorkerEntryLayout,
  resolveWorkerThreadEntryPath
} from '../../worker-threads/worker-thread-entry-path'
import { WorkerThreadRequestQueue } from '../../worker-threads/worker-thread-request-queue'
import type {
  WorkerRequestTransport,
  WorkerThreadFactory
} from '../../worker-threads/worker-thread-transport'
import type { ArcanSql, SqlFila, SqlSentencia, SqlValor } from './arcan-sql'
import type { ArcanDbOrden, ArcanDbPeticion, ArcanDbRespuesta } from './arcan-db-worker-protocol'

const WORKER_ENTRY_FILENAME = 'arcan-db-worker-entry.js'
const TIEMPO_MAXIMO_MS = 15_000
const IDLE_TEARDOWN_MS = 60_000

function spawnArcanDbWorker(): WorkerRequestTransport {
  return spawnWorkerThread(
    resolveWorkerThreadEntryPath(currentWorkerEntryLayout(__dirname), WORKER_ENTRY_FILENAME),
    { name: 'arcan-db' }
  )
}

let cola: WorkerThreadRequestQueue<ArcanDbPeticion, ArcanDbRespuesta> | null = null

function obtenerCola(
  factory: WorkerThreadFactory = spawnArcanDbWorker
): WorkerThreadRequestQueue<ArcanDbPeticion, ArcanDbRespuesta> {
  cola ??= new WorkerThreadRequestQueue({
    factory,
    idleTeardownMs: IDLE_TEARDOWN_MS,
    maxConsecutiveDeaths: 2,
    // A timed-out transaction can still be inside SQLite; never start a second worker beside it.
    awaitRetirement: true,
    createUnavailableError: (message) => new Error(message),
    describeTimeout: (ms) => `la base local de Arcan no respondió en ${ms} ms`,
    describeExit: (code) => `la base local de Arcan se cerró con código ${code}`,
    describeCrashLoop: (lastError) => `la base local de Arcan falló varias veces: ${lastError}`,
    onUnavailable: (error) => console.warn('[arcan] SQLite worker unavailable:', error)
  })
  return cola
}

async function enviar(ruta: string, orden: ArcanDbOrden): Promise<SqlFila[]> {
  const respuesta = await obtenerCola().dispatch(
    (id): ArcanDbPeticion => ({ id, ruta, orden }),
    TIEMPO_MAXIMO_MS
  )
  if (!respuesta.ok) {
    throw new Error(respuesta.error)
  }
  return respuesta.filas
}

/** A local SQLite file reached through the worker. */
export class SqliteLocal implements ArcanSql {
  constructor(private readonly ruta: string) {}

  consultar(sql: string, args: readonly SqlValor[] = []): Promise<SqlFila[]> {
    return enviar(this.ruta, { op: 'consultar', sql, args: [...args] })
  }

  async ejecutar(sql: string, args: readonly SqlValor[] = []): Promise<void> {
    await this.consultar(sql, args)
  }

  async lote(sentencias: readonly SqlSentencia[]): Promise<void> {
    if (sentencias.length > 0) {
      await enviar(this.ruta, { op: 'lote', sentencias: [...sentencias] })
    }
  }

  async cerrar(): Promise<void> {
    await enviar(this.ruta, { op: 'cerrar' })
  }
}
