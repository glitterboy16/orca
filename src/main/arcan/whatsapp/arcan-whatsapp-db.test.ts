import { describe, expect, it } from 'vitest'
import type { WhatsappContacto } from '../../../shared/arcan/arcan-whatsapp-tipos'
import { sqlEnMemoria } from '../datos/arcan-sql.fake'
import { WhatsappDb } from './arcan-whatsapp-db'
import type { MensajePagina } from './arcan-whatsapp-pagina'
import { procesarChats } from './arcan-whatsapp-proceso'

const NACHO: WhatsappContacto = {
  duenoId: 'dueno-nacho',
  nombre: 'Nacho',
  jid: '34600111222@s.whatsapp.net',
  chatEncontrado: true
}

function msg(id: string, t: number, extra: Partial<MensajePagina> = {}): MensajePagina {
  return {
    id,
    deMi: false,
    autor: null,
    t,
    tipo: 'chat',
    texto: `texto ${id}`,
    nombreArchivo: null,
    mime: null,
    unaVez: false,
    ...extra
  }
}

function pasada(mensajes: MensajePagina[], otros: MensajePagina[] = []) {
  return procesarChats(
    [
      { clave: '34600111222', mensajes },
      { clave: '34999000111', mensajes: otros }
    ],
    [NACHO]
  )
}

describe('WhatsApp capture storage', () => {
  it('keeps every captured message after WhatsApp expires, revokes or edits it', async () => {
    const db = new WhatsappDb(sqlEnMemoria())
    await db.preparar()

    const primera = pasada(
      [
        msg('temporal', 100, { texto: 'Mañana abrimos a las 9' }),
        msg('foto', 110, { tipo: 'image', texto: 'La carta nueva', mime: 'image/jpeg' }),
        msg('aviso', 120, { tipo: 'e2e_notification', texto: null }),
        msg('unavez', 130, { tipo: 'image', unaVez: true }),
        msg('mio', 140, { deMi: true, texto: 'Perfecto' })
      ],
      [msg('ajeno', 150)]
    )
    expect([...primera.candidatos.keys()]).toEqual(['foto'])
    expect(await db.guardar(primera.capturados, 1_000)).toEqual([
      'temporal',
      'foto',
      'unavez',
      'mio'
    ])

    // The temporary message expired, the photo was deleted for everyone and Angel's own was edited.
    const segunda = pasada([
      msg('foto', 110, { tipo: 'revoked', texto: null }),
      msg('mio', 140, { deMi: true, texto: 'Perfecto, gracias' })
    ])
    expect(await db.guardar(segunda.capturados, 2_000)).toEqual([])

    const { mensajes, hayMas } = await db.listar(NACHO.duenoId, null, 10)
    expect(hayMas).toBe(false)
    expect(mensajes.map((m) => [m.id, m.tipo, m.texto, m.autor])).toEqual([
      ['temporal', 'texto', 'Mañana abrimos a las 9', 'Nacho'],
      ['foto', 'imagen', 'La carta nueva', 'Nacho'],
      ['unavez', 'imagen', 'Foto o vídeo de ver una vez: WhatsApp no deja guardarlo.', 'Nacho'],
      ['mio', 'texto', 'Perfecto, gracias', null]
    ])
    expect(mensajes.every((m) => m.chatJid === '34600111222@s.whatsapp.net')).toBe(true)

    expect((await db.nuevosPorDueno()).get(NACHO.duenoId)).toBe(3)
    await db.marcarVisto([NACHO.duenoId], 140_000)
    expect((await db.nuevosPorDueno()).get(NACHO.duenoId)).toBeUndefined()

    const pagina = await db.listar(NACHO.duenoId, 140_000, 2)
    expect(pagina.mensajes.map((m) => m.id)).toEqual(['foto', 'unavez'])
    expect(pagina.hayMas).toBe(true)
  })

  it('replaces a summary whole and counts only messages after it', async () => {
    const db = new WhatsappDb(sqlEnMemoria())
    await db.preparar()
    await db.guardar(pasada([msg('a', 100), msg('b', 200), msg('c', 300)]).capturados, 1_000)
    expect((await db.sinResumir([NACHO.duenoId])).get(NACHO.duenoId)).toBe(3)

    await db.guardarResumen(
      NACHO.duenoId,
      new Map([
        ['e-1', 'uno'],
        ['e-2', 'dos']
      ]),
      '',
      200_000,
      5
    )
    await db.guardarResumen(NACHO.duenoId, new Map([['e-1', 'uno bis']]), 'general', 200_000, 6)
    const filas = await db.resumenes([NACHO.duenoId])
    expect(filas.map((f) => [f.empresaId, f.texto, f.hastaTs])).toEqual([
      ['e-1', 'uno bis', 200_000],
      [null, 'general', 200_000]
    ])
    expect((await db.sinResumir([NACHO.duenoId])).get(NACHO.duenoId)).toBe(1)
    expect((await db.mensajesDesde(NACHO.duenoId, 200_000, 10)).mensajes.map((m) => m.id)).toEqual([
      'c'
    ])
  })
})
