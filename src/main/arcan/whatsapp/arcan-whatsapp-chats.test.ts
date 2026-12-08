import { describe, expect, it } from 'vitest'
import { chatsQueCoinciden, palabrasDe } from './arcan-whatsapp-chats'

describe('chatsQueCoinciden', () => {
  it('matches any word ignoring case and accents, and nothing for an empty filter', () => {
    const chats = [
      { jid: '1@s.whatsapp.net', nombre: 'Pepa COOPERATIVA', grupo: false, ultimoTs: null },
      { jid: '2@g.us', nombre: 'Cooperatíva LZ socios', grupo: true, ultimoTs: null },
      { jid: '3@s.whatsapp.net', nombre: 'Mamá', grupo: false, ultimoTs: null },
      { jid: '4@s.whatsapp.net', nombre: 'Bar Asociación', grupo: false, ultimoTs: null }
    ]
    expect(
      chatsQueCoinciden(chats, palabrasDe(' cooperativa , asociacion ')).map((c) => c.jid)
    ).toEqual(['1@s.whatsapp.net', '2@g.us', '4@s.whatsapp.net'])
    expect(chatsQueCoinciden(chats, palabrasDe(' , '))).toEqual([])
  })
})
