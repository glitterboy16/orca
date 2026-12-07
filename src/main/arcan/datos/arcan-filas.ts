import {
  CONTACTO_ROLES,
  EMPRESA_ESTADOS,
  EMPRESA_TIPOS,
  type ContactoRol,
  type EmpresaEstado,
  type EmpresaTipo,
  type Tarea
} from '../../../shared/arcan/arcan-tipos'
import type { SqlFila, SqlValor } from './arcan-sql'

export const texto = (v: SqlValor | undefined): string =>
  v === null || v === undefined ? '' : String(v)
export const textoONulo = (v: SqlValor | undefined): string | null =>
  v === null || v === undefined || v === '' ? null : String(v)
export const numero = (v: SqlValor | undefined): number =>
  typeof v === 'number' ? v : Number(v ?? 0)

function enLista<T extends string>(lista: readonly T[], v: SqlValor | undefined, defecto: T): T {
  return lista.find((x) => x === v) ?? defecto
}

export const tipoDe = (v: SqlValor | undefined): EmpresaTipo => enLista(EMPRESA_TIPOS, v, 'otro')
export const estadoDe = (v: SqlValor | undefined): EmpresaEstado =>
  enLista(EMPRESA_ESTADOS, v, 'sin_empezar')
export const rolDe = (v: SqlValor | undefined): ContactoRol =>
  enLista(CONTACTO_ROLES, v, 'encargado')

export function limpio(v: string | null | undefined): string | null {
  const t = v?.trim()
  return t ? t : null
}

// The person who heads a company: its first `dueno` contact, else its first contact.
export const DUENO_PRINCIPAL = `(SELECT c.dueno_id FROM empresa_contacto c WHERE c.empresa_id = e.id
  ORDER BY CASE c.rol WHEN 'dueno' THEN 0 ELSE 1 END, c.rowid LIMIT 1)`

export function aTarea(f: SqlFila): Tarea {
  return {
    id: texto(f.id),
    empresaId: texto(f.empresa_id),
    texto: texto(f.texto),
    hecha: numero(f.hecha) === 1,
    creada: numero(f.creada)
  }
}

export function nombreDeCarpeta(ruta: string | null): string {
  const partes = (ruta ?? '').split(/[\\/]/).filter(Boolean)
  return partes.at(-1) ?? 'Proyecto'
}
