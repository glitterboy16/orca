// Turso over HTTP (Hrana v2 pipeline): no driver dependency, just fetch.
import type { ArcanSql, SqlFila, SqlSentencia, SqlValor } from './arcan-sql'
import { HranaPipeline, type HranaRespuesta, type HranaValor } from './turso-hrana'

type HranaSentencia = { sql: string; args: HranaValor[] }

type HranaCondicion = { type: 'ok'; step: number } | { type: 'not'; cond: HranaCondicion }

const TIEMPO_MAXIMO_MS = 15_000

/** `libsql://`, `turso://`, `wss://` and `https://` all name the same database over HTTPS. */
export function urlHttpTurso(url: string): string {
  const limpia = url.trim().replace(/^(libsql|turso|wss|ws|http):\/\//i, 'https://')
  const parsed = new URL(limpia.includes('://') ? limpia : `https://${limpia}`)
  if (parsed.protocol !== 'https:' || !parsed.hostname) {
    throw new Error('La URL de Turso no es válida.')
  }
  return `https://${parsed.host}`
}

function aHrana(valor: SqlValor): HranaValor {
  if (valor === null) {
    return { type: 'null' }
  }
  if (typeof valor === 'number') {
    return Number.isInteger(valor)
      ? { type: 'integer', value: String(valor) }
      : { type: 'float', value: valor }
  }
  return { type: 'text', value: valor }
}

function deHrana(valor: HranaValor): SqlValor {
  switch (valor.type) {
    case 'null':
      return null
    case 'integer':
      return Number(valor.value)
    case 'float':
      return valor.value
    case 'text':
      return valor.value
    case 'blob':
      return valor.base64
  }
}

function sentencia(sql: string, args: readonly SqlValor[] = []): HranaSentencia {
  return { sql, args: args.map(aHrana) }
}

function describirEstado(status: number): string {
  if (status === 401 || status === 403) {
    return `Turso rechazó el token (${status}). Revisa el token de acceso.`
  }
  if (status === 404) {
    return 'Turso no encuentra esa base de datos (404). Revisa la URL.'
  }
  return `Turso respondió con un error (${status}).`
}

export class TursoSql implements ArcanSql {
  private readonly base: string

  constructor(
    url: string,
    private readonly token: string,
    private readonly fetchImpl: typeof fetch = fetch
  ) {
    this.base = urlHttpTurso(url)
  }

  private async pipeline(requests: unknown[]): Promise<HranaRespuesta[]> {
    let res: Response
    try {
      res = await this.fetchImpl(`${this.base}/v2/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ requests: [...requests, { type: 'close' }] }),
        signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS)
      })
    } catch (error) {
      const detalle = error instanceof Error ? error.message : String(error)
      throw new Error(`No se pudo conectar con Turso: ${detalle}`)
    }
    if (!res.ok) {
      throw new Error(describirEstado(res.status))
    }
    const cuerpo = HranaPipeline.safeParse(await res.json())
    if (!cuerpo.success) {
      throw new Error('Turso devolvió una respuesta inesperada.')
    }
    return cuerpo.data.results
  }

  async consultar(sql: string, args?: readonly SqlValor[]): Promise<SqlFila[]> {
    const [resultado] = await this.pipeline([{ type: 'execute', stmt: sentencia(sql, args) }])
    if (!resultado || resultado.type === 'error') {
      throw new Error(resultado?.error.message ?? 'Turso no devolvió resultado.')
    }
    if (resultado.response.type !== 'execute') {
      throw new Error('Turso devolvió una respuesta inesperada.')
    }
    const { cols, rows } = resultado.response.result
    return rows.map((fila) => {
      const objeto: SqlFila = {}
      cols.forEach((col, i) => {
        objeto[col.name ?? String(i)] = deHrana(fila[i] ?? { type: 'null' })
      })
      return objeto
    })
  }

  async ejecutar(sql: string, args?: readonly SqlValor[]): Promise<void> {
    await this.consultar(sql, args)
  }

  async lote(sentencias: readonly SqlSentencia[]): Promise<void> {
    if (sentencias.length === 0) {
      return
    }
    // Same shape as libsql's client: each step runs only if the previous one did, then COMMIT or ROLLBACK.
    const steps: { stmt: HranaSentencia; condition?: HranaCondicion }[] = [
      { stmt: sentencia('BEGIN') }
    ]
    for (const s of sentencias) {
      steps.push({
        stmt: sentencia(s.sql, s.args),
        condition: { type: 'ok', step: steps.length - 1 }
      })
    }
    const commit = steps.length
    steps.push({ stmt: sentencia('COMMIT'), condition: { type: 'ok', step: commit - 1 } })
    steps.push({
      stmt: sentencia('ROLLBACK'),
      condition: { type: 'not', cond: { type: 'ok', step: commit } }
    })
    const [resultado] = await this.pipeline([{ type: 'batch', batch: { steps } }])
    if (!resultado || resultado.type === 'error') {
      throw new Error(resultado?.error.message ?? 'Turso no devolvió resultado.')
    }
    if (resultado.response.type !== 'batch') {
      throw new Error('Turso devolvió una respuesta inesperada.')
    }
    const fallo = resultado.response.result.step_errors.find((e) => e !== null)
    if (fallo) {
      throw new Error(fallo.message)
    }
  }

  async cerrar(): Promise<void> {}
}
