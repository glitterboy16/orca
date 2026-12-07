// Electron-free: shared by the local SQLite worker, the Turso HTTP client and the repository.
export type SqlValor = string | number | null
export type SqlFila = Record<string, SqlValor>
export type SqlSentencia = { sql: string; args?: readonly SqlValor[] }

export type ArcanSql = {
  consultar(sql: string, args?: readonly SqlValor[]): Promise<SqlFila[]>
  ejecutar(sql: string, args?: readonly SqlValor[]): Promise<void>
  /** All or nothing: one transaction. */
  lote(sentencias: readonly SqlSentencia[]): Promise<void>
  cerrar(): Promise<void>
}
