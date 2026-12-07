import { join } from 'node:path'
import { carpetaArcan } from '../arcan-servicio'
import { BibliotecaDb } from '../biblioteca/arcan-biblioteca-db'
import { WhatsappDb } from '../whatsapp/arcan-whatsapp-db'
import { SqliteLocal } from './arcan-db-worker-client'

type BaseLocal = { whatsapp: WhatsappDb; biblioteca: BibliotecaDb }

let base: Promise<BaseLocal> | null = null

/** What stays on this computer (messages, summaries, library) shares one SQLite file. */
export function baseLocal(): Promise<BaseLocal> {
  base ??= (async () => {
    const sql = new SqliteLocal(join(carpetaArcan(), 'whatsapp.db'))
    const whatsapp = new WhatsappDb(sql)
    const biblioteca = new BibliotecaDb(sql)
    await whatsapp.preparar()
    await biblioteca.preparar()
    return { whatsapp, biblioteca }
  })().catch((error: unknown) => {
    base = null
    throw error
  })
  return base
}
