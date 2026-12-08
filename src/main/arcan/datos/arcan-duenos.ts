// Contacts (owners and staff), shared by every company they appear in.
import { randomUUID } from 'node:crypto'
import type { Dueno } from '../../../shared/arcan/arcan-tipos'
import { claveDeJid } from '../whatsapp/arcan-whatsapp-chats'
import type { ArcanSql, SqlSentencia } from './arcan-sql'
import { texto, textoONulo } from './arcan-filas'

export async function listarDuenos(sql: ArcanSql): Promise<Dueno[]> {
  const filas = await sql.consultar('SELECT * FROM dueno ORDER BY nombre COLLATE NOCASE')
  return filas.map((f) => ({
    id: texto(f.id),
    nombre: texto(f.nombre),
    whatsappJid: textoONulo(f.whatsapp_jid),
    notas: textoONulo(f.notas)
  }))
}

/** Saves each chat as a contact with no company yet; chats someone already has are skipped. */
export async function anadirDuenos(
  sql: ArcanSql,
  chats: readonly { nombre: string; jid: string }[]
): Promise<number> {
  const tomados = new Set(
    (await listarDuenos(sql)).flatMap((d) => (d.whatsappJid ? [claveDeJid(d.whatsappJid)] : []))
  )
  const lote: SqlSentencia[] = []
  for (const chat of chats) {
    const clave = claveDeJid(chat.jid)
    if (!clave || tomados.has(clave)) {
      continue
    }
    tomados.add(clave)
    lote.push({
      sql: 'INSERT INTO dueno (id, nombre, whatsapp_jid, notas) VALUES (?, ?, ?, NULL)',
      args: [randomUUID(), chat.nombre.trim().slice(0, 200) || `+${clave}`, chat.jid]
    })
  }
  if (lote.length > 0) {
    await sql.lote(lote)
  }
  return lote.length
}
