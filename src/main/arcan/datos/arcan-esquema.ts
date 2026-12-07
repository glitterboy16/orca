// SPEC §4 (Turso and its local stand-in share it). Additive only: both stores may hold older copies.
export const ESQUEMA_DATOS: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS boveda (id TEXT PRIMARY KEY, nombre TEXT NOT NULL, creada INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS dueno (id TEXT PRIMARY KEY, nombre TEXT NOT NULL, whatsapp_jid TEXT, notas TEXT)`,
  `CREATE TABLE IF NOT EXISTS empresa (
    id TEXT PRIMARY KEY, boveda_id TEXT NOT NULL, nombre TEXT NOT NULL, tipo TEXT NOT NULL,
    direccion TEXT, estado TEXT NOT NULL, notas TEXT, web_url TEXT, tiktok_url TEXT,
    facebook_url TEXT, instagram_url TEXT)`,
  `CREATE TABLE IF NOT EXISTS empresa_contacto (
    empresa_id TEXT NOT NULL, dueno_id TEXT NOT NULL, rol TEXT NOT NULL,
    PRIMARY KEY (empresa_id, dueno_id))`,
  `CREATE TABLE IF NOT EXISTS empresa_alias (empresa_id TEXT NOT NULL, alias TEXT NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS proyecto (
    id TEXT PRIMARY KEY, empresa_id TEXT NOT NULL, nombre TEXT NOT NULL, ruta_local TEXT, repo_url TEXT)`,
  `CREATE TABLE IF NOT EXISTS tarea (
    id TEXT PRIMARY KEY, empresa_id TEXT NOT NULL, texto TEXT NOT NULL, hecha INTEGER NOT NULL DEFAULT 0,
    creada INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS empresa_boveda ON empresa (boveda_id)`,
  `CREATE INDEX IF NOT EXISTS contacto_dueno ON empresa_contacto (dueno_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS alias_empresa ON empresa_alias (empresa_id, alias)`,
  `CREATE INDEX IF NOT EXISTS proyecto_empresa ON proyecto (empresa_id)`,
  `CREATE INDEX IF NOT EXISTS tarea_empresa ON tarea (empresa_id)`
]

/** Copy order for moving local data to Turso: parents before children. */
export const TABLAS_DATOS = [
  'boveda',
  'dueno',
  'empresa',
  'empresa_contacto',
  'empresa_alias',
  'proyecto',
  'tarea'
] as const
