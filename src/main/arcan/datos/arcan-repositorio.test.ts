import { DatabaseSync, type SQLOutputValue } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import type { EmpresaEntrada } from '../../../shared/arcan/arcan-tipos'
import { ArcanRepositorio } from './arcan-repositorio'
import type { ArcanSql, SqlFila, SqlValor } from './arcan-sql'

function valor(v: SQLOutputValue): SqlValor {
  return typeof v === 'bigint' ? Number(v) : v instanceof Uint8Array ? null : v
}

function sqlEnMemoria(): ArcanSql {
  const db = new DatabaseSync(':memory:')
  const consultar = async (sql: string, args: readonly SqlValor[] = []): Promise<SqlFila[]> =>
    db
      .prepare(sql)
      .all(...args)
      .map((f) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, valor(v)])))
  return {
    consultar,
    ejecutar: async (sql, args) => {
      await consultar(sql, args)
    },
    lote: async (sentencias) => {
      db.exec('BEGIN')
      try {
        for (const s of sentencias) {
          db.prepare(s.sql).run(...(s.args ?? []))
        }
        db.exec('COMMIT')
      } catch (error) {
        db.exec('ROLLBACK')
        throw error
      }
    },
    cerrar: async () => db.close()
  }
}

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
})
