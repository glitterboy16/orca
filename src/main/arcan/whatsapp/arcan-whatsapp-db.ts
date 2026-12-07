import { basename } from 'node:path'
import {
  MENSAJE_TIPOS,
  type Mensaje,
  type MensajeTipo
} from '../../../shared/arcan/arcan-whatsapp-tipos'
import type { ArcanSql, SqlFila, SqlSentencia, SqlValor } from '../datos/arcan-sql'
import { numero, texto, textoONulo } from '../datos/arcan-filas'

const ESQUEMA = [
  `CREATE TABLE IF NOT EXISTS mensaje (
    id TEXT PRIMARY KEY, chat_jid TEXT NOT NULL, dueno_id TEXT NOT NULL, de_mi INTEGER NOT NULL,
    autor TEXT, tipo TEXT NOT NULL, texto TEXT, archivo_ruta TEXT, ts INTEGER NOT NULL,
    capturado_ts INTEGER NOT NULL)`,
  `CREATE INDEX IF NOT EXISTS mensaje_dueno_ts ON mensaje (dueno_id, ts)`,
  `CREATE TABLE IF NOT EXISTS resumen (
    dueno_id TEXT NOT NULL, empresa_id TEXT, texto TEXT NOT NULL, hasta_ts INTEGER NOT NULL,
    generado_ts INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS visto (dueno_id TEXT PRIMARY KEY, hasta_ts INTEGER NOT NULL)`,
  `CREATE TABLE IF NOT EXISTS meta (clave TEXT PRIMARY KEY, valor TEXT NOT NULL)`
]

const TIPOS_CON_ARCHIVO: readonly MensajeTipo[] = ['imagen', 'audio', 'archivo']
const TROZO = 400

export type MensajeCapturado = Omit<Mensaje, 'archivo'>

export type MensajeGuardado = Mensaje & { archivoRuta: string | null }

function tipoDe(valor: SqlValor): MensajeTipo {
  return MENSAJE_TIPOS.find((t) => t === valor) ?? 'otro'
}

function aMensaje(f: SqlFila): MensajeGuardado {
  const ruta = textoONulo(f.archivo_ruta)
  return {
    id: texto(f.id),
    chatJid: texto(f.chat_jid),
    duenoId: texto(f.dueno_id),
    deMi: numero(f.de_mi) === 1,
    autor: textoONulo(f.autor),
    tipo: tipoDe(f.tipo),
    texto: textoONulo(f.texto),
    archivo: ruta ? basename(ruta) : null,
    archivoRuta: ruta,
    ts: numero(f.ts)
  }
}

function sinRuta({ archivoRuta: _ruta, ...mensaje }: MensajeGuardado): Mensaje {
  return mensaje
}

function marcas(n: number): string {
  return Array.from({ length: n }, () => '?').join(', ')
}

/** Messages live only here, on this computer: never in Turso. */
export class WhatsappDb {
  constructor(private readonly sql: ArcanSql) {}

  async preparar(): Promise<void> {
    await this.sql.lote(ESQUEMA.map((s) => ({ sql: s })))
  }

  /** Saves what is new and returns those ids. An edited text updates; nothing is ever deleted. */
  async guardar(mensajes: readonly MensajeCapturado[], ahora: number): Promise<string[]> {
    const nuevos: string[] = []
    for (let i = 0; i < mensajes.length; i += TROZO) {
      const trozo = mensajes.slice(i, i + TROZO)
      const existentes = await this.sql.consultar(
        `SELECT id, tipo, texto FROM mensaje WHERE id IN (${marcas(trozo.length)})`,
        trozo.map((m) => m.id)
      )
      const previos = new Map(existentes.map((f) => [texto(f.id), f]))
      const sentencias: SqlSentencia[] = []
      for (const m of trozo) {
        const previo = previos.get(m.id)
        if (!previo) {
          nuevos.push(m.id)
          sentencias.push({
            sql: `INSERT INTO mensaje (id, chat_jid, dueno_id, de_mi, autor, tipo, texto, ts, capturado_ts)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            args: [
              m.id,
              m.chatJid,
              m.duenoId,
              m.deMi ? 1 : 0,
              m.autor,
              m.tipo,
              m.texto,
              m.ts,
              ahora
            ]
          })
        } else if (
          m.tipo === 'texto' &&
          previo.tipo === 'texto' &&
          m.texto &&
          m.texto !== previo.texto
        ) {
          sentencias.push({
            sql: 'UPDATE mensaje SET texto = ? WHERE id = ?',
            args: [m.texto, m.id]
          })
        }
      }
      await this.sql.lote(sentencias)
    }
    return nuevos
  }

  async ponerArchivo(id: string, ruta: string): Promise<void> {
    await this.sql.ejecutar('UPDATE mensaje SET archivo_ruta = ? WHERE id = ?', [ruta, id])
  }

  async mensaje(id: string): Promise<MensajeGuardado | null> {
    const [fila] = await this.sql.consultar('SELECT * FROM mensaje WHERE id = ?', [id])
    return fila ? aMensaje(fila) : null
  }

  async listar(
    duenoId: string,
    antesDe: number | null,
    limite: number
  ): Promise<{ mensajes: Mensaje[]; hayMas: boolean }> {
    const filas = await this.sql.consultar(
      'SELECT * FROM mensaje WHERE dueno_id = ? AND ts < ? ORDER BY ts DESC LIMIT ?',
      [duenoId, antesDe ?? Number.MAX_SAFE_INTEGER, limite + 1]
    )
    return {
      mensajes: filas
        .slice(0, limite)
        .map((f) => sinRuta(aMensaje(f)))
        .toReversed(),
      hayMas: filas.length > limite
    }
  }

  async archivos(duenoIds: readonly string[]): Promise<Mensaje[]> {
    if (duenoIds.length === 0) {
      return []
    }
    const filas = await this.sql.consultar(
      `SELECT * FROM mensaje WHERE dueno_id IN (${marcas(duenoIds.length)})
        AND tipo IN (${marcas(TIPOS_CON_ARCHIVO.length)}) ORDER BY ts DESC LIMIT 500`,
      [...duenoIds, ...TIPOS_CON_ARCHIVO]
    )
    return filas.map((f) => sinRuta(aMensaje(f)))
  }

  /** Unread count per contact: messages from them after Angel last opened the chat in Arcan. */
  async nuevosPorDueno(): Promise<Map<string, number>> {
    const filas = await this.sql.consultar(
      `SELECT m.dueno_id, COUNT(*) AS n FROM mensaje m LEFT JOIN visto v ON v.dueno_id = m.dueno_id
        WHERE m.de_mi = 0 AND m.ts > COALESCE(v.hasta_ts, 0) GROUP BY m.dueno_id`
    )
    return new Map(filas.map((f) => [texto(f.dueno_id), numero(f.n)]))
  }

  async marcarVisto(duenoIds: readonly string[], hasta: number): Promise<void> {
    await this.sql.lote(
      duenoIds.map((id) => ({
        sql: `INSERT INTO visto (dueno_id, hasta_ts) VALUES (?, ?)
          ON CONFLICT(dueno_id) DO UPDATE SET hasta_ts = excluded.hasta_ts`,
        args: [id, hasta]
      }))
    )
  }

  async ultimoMensajeTs(): Promise<number | null> {
    const [fila] = await this.sql.consultar('SELECT MAX(ts) AS ts FROM mensaje')
    return fila && fila.ts !== null ? numero(fila.ts) : null
  }

  async leerMeta(clave: string): Promise<string | null> {
    const [fila] = await this.sql.consultar('SELECT valor FROM meta WHERE clave = ?', [clave])
    return fila ? texto(fila.valor) : null
  }

  async ponerMeta(clave: string, valor: string): Promise<void> {
    await this.sql.ejecutar(
      `INSERT INTO meta (clave, valor) VALUES (?, ?)
        ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
      [clave, valor]
    )
  }
}
