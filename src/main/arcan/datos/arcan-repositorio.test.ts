import { describe, expect, it } from 'vitest'
import type { EmpresaEntrada } from '../../../shared/arcan/arcan-tipos'
import { ArcanRepositorio } from './arcan-repositorio'
import { sqlEnMemoria } from './arcan-sql.fake'

function entrada(bovedaId: string, nombre: string, extra: Partial<EmpresaEntrada>): EmpresaEntrada {
  return {
    id: null,
    bovedaId,
    nombre,
    tipo: 'bar',
    direccion: null,
    estado: 'sin_empezar',
    notas: null,
    webUrl: null,
    tiktokUrl: null,
    facebookUrl: null,
    instagramUrl: null,
    contactos: [],
    alias: [],
    proyectos: [],
    ...extra
  }
}

describe('ArcanRepositorio', () => {
  it('keeps one shared owner and every untouched row across re-saves and deletes', async () => {
    const repo = new ArcanRepositorio(sqlEnMemoria())
    await repo.prepararEsquema()
    const { id: bovedaId } = await repo.crearBoveda('Cooperativa LZ')

    const { id: bocaditoId } = await repo.guardarEmpresa(
      entrada(bovedaId, 'El Bocadito', {
        contactos: [
          {
            duenoId: null,
            nombre: 'Nacho',
            whatsappJid: '34600111222@s.whatsapp.net',
            rol: 'dueno'
          }
        ],
        proyectos: [
          { id: null, nombre: '', rutaLocal: 'C:\\webs\\bocadito', repoUrl: null },
          { id: null, nombre: 'Carta', rutaLocal: 'C:\\webs\\carta', repoUrl: null }
        ]
      })
    )
    const [nacho] = await repo.listarDuenos()
    const { id: casaId } = await repo.guardarEmpresa(
      entrada(bovedaId, 'Casa Tere', {
        contactos: [
          { duenoId: nacho?.id ?? null, nombre: 'Nacho', whatsappJid: null, rol: 'dueno' }
        ]
      })
    )

    const bocadito = await repo.obtenerEmpresa(bocaditoId)
    const [web, carta] =
      bocadito?.proyectos.toSorted((a, b) => a.nombre.localeCompare(b.nombre)) ?? []
    expect(web?.nombre).toBe('bocadito')
    await repo.guardarEmpresa({
      ...entrada(bovedaId, 'El Bocadito', {}),
      id: bocaditoId,
      contactos: bocadito?.contactos ?? [],
      proyectos: web ? [{ ...web, rutaLocal: 'C:\\webs\\bocadito-v2' }] : []
    })
    await repo.borrarEmpresa(casaId)

    const despues = await repo.obtenerEmpresa(bocaditoId)
    expect(await repo.listarDuenos()).toHaveLength(1)
    expect(despues?.contactos.map((c) => c.duenoId)).toEqual([nacho?.id])
    expect(despues?.proyectos).toEqual([
      {
        id: web?.id,
        empresaId: bocaditoId,
        nombre: 'bocadito',
        rutaLocal: 'C:\\webs\\bocadito-v2',
        repoUrl: null
      }
    ])
    expect(carta).toBeDefined()
    expect(await repo.obtenerEmpresa(casaId)).toBeNull()
    expect((await repo.listarEmpresas(bovedaId)).map((e) => e.duenoNombre)).toEqual(['Nacho'])
  })

  it('saves matching chats as contacts once, never twice for a chat someone already has', async () => {
    const repo = new ArcanRepositorio(sqlEnMemoria())
    await repo.prepararEsquema()
    const { id: bovedaId } = await repo.crearBoveda('Cooperativa LZ')
    await repo.guardarEmpresa(
      entrada(bovedaId, 'El Bocadito', {
        contactos: [
          {
            duenoId: null,
            nombre: 'Nacho',
            whatsappJid: '34600111222@s.whatsapp.net',
            rol: 'dueno'
          }
        ]
      })
    )
    const chats = [
      { nombre: 'Nacho Cooperativa', jid: '34600111222@s.whatsapp.net' },
      { nombre: 'Pepa Cooperativa', jid: '34600333444@s.whatsapp.net' },
      { nombre: 'Cooperativa LZ', jid: '120363000000000000@g.us' }
    ]
    expect(await repo.anadirDuenos(chats)).toBe(2)
    expect(await repo.anadirDuenos(chats)).toBe(0)
    expect((await repo.listarDuenos()).map((d) => [d.nombre, d.whatsappJid])).toEqual([
      ['Cooperativa LZ', '120363000000000000@g.us'],
      ['Nacho', '34600111222@s.whatsapp.net'],
      ['Pepa Cooperativa', '34600333444@s.whatsapp.net']
    ])
  })
})
