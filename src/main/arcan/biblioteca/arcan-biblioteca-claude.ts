import type { SqlSentencia } from '../datos/arcan-sql'
import { baseLocal } from '../datos/arcan-local'
import type { ExtraidoBiblioteca } from '../resumenes/arcan-resumen-prompt'
import type { FilaBiblioteca, NuevaFila } from './arcan-biblioteca-db'
import { sellar } from './arcan-biblioteca'

const MAXIMO_CONOCIDOS = 150

const normal = (texto: string | null): string =>
  (texto ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim()

const digitos = (texto: string | null): string => (texto ?? '').replace(/\D/g, '')

type Comparable = Pick<FilaBiblioteca, 'apartado' | 'titulo' | 'valor' | 'telefono' | 'email'>

/** Whether two entries describe the same thing, however Claude or Angel worded the rest. */
export function mismaEntrada(a: Comparable, b: Comparable): boolean {
  if (a.apartado !== b.apartado) {
    return false
  }
  if (a.apartado === 'contacto') {
    const ta = digitos(a.telefono)
    return (
      (ta.length >= 6 && ta === digitos(b.telefono)) ||
      (Boolean(a.email) && normal(a.email) === normal(b.email)) ||
      normal(a.titulo) === normal(b.titulo)
    )
  }
  if (a.apartado === 'credencial') {
    return (
      normal(a.titulo) === normal(b.titulo) &&
      (!a.valor || !b.valor || normal(a.valor) === normal(b.valor))
    )
  }
  return normal(a.titulo) === normal(b.titulo)
}

/** What the library already holds, without passwords, so Claude updates instead of repeating. */
export async function conocidosPara(
  empresaIds: readonly string[],
  duenoId: string
): Promise<string[]> {
  const filas = await (await baseLocal()).biblioteca.enAmbito(empresaIds, duenoId)
  return filas
    .slice(0, MAXIMO_CONOCIDOS)
    .map(
      (f) =>
        `${f.empresaId ?? 'general'} · ${f.apartado} · ${f.titulo}${f.valor ? ` (${f.valor.slice(0, 120)})` : ''}`
    )
}

function selladoSeguro(secreto: string | null): string | null {
  if (!secreto) {
    return null
  }
  try {
    return sellar(secreto)
  } catch {
    return null
  }
}

/** Adds what Claude found; its own earlier entries get updated, Angel's are never touched. */
export async function mezclarDeClaude(
  duenoId: string,
  empresaIds: readonly string[],
  extraidos: readonly ExtraidoBiblioteca[]
): Promise<number> {
  const db = (await baseLocal()).biblioteca
  const filas = await db.enAmbito(empresaIds, duenoId)
  const ahora = Date.now()
  const sentencias: SqlSentencia[] = []
  for (const item of extraidos) {
    const empresaId = item.empresaId && empresaIds.includes(item.empresaId) ? item.empresaId : null
    const previa = filas.find(
      (f) =>
        f.empresaId === empresaId &&
        (empresaId !== null || f.duenoId === duenoId) &&
        mismaEntrada(f, item)
    )
    const secreto = selladoSeguro(item.secreto)
    if (previa?.origen === 'manual') {
      continue
    }
    if (previa) {
      sentencias.push(
        db.sentenciaActualizar(
          previa.id,
          {
            titulo: previa.titulo,
            valor: item.valor ?? previa.valor,
            telefono: item.telefono ?? previa.telefono,
            email: item.email ?? previa.email,
            enlace: item.enlace ?? previa.enlace,
            notas: item.notas ?? previa.notas,
            origen: 'claude',
            ...(secreto ? { secreto } : {})
          },
          ahora
        )
      )
      continue
    }
    const nueva: NuevaFila = {
      apartado: item.apartado,
      empresaId,
      duenoId,
      titulo: item.titulo,
      valor: item.valor,
      telefono: item.telefono,
      email: item.email,
      enlace: item.enlace,
      notas:
        item.secreto && !secreto
          ? [item.notas, 'No se pudo cifrar la contraseña, así que no se guardó.']
              .filter(Boolean)
              .join('\n')
          : item.notas,
      secreto,
      ruta: null,
      origen: 'claude',
      clave: null
    }
    sentencias.push(db.sentenciaInsertar(nueva, ahora))
    filas.push({
      ...nueva,
      id: '',
      tieneSecreto: Boolean(secreto),
      archivo: null,
      actualizado: ahora
    })
  }
  await db.lote(sentencias)
  return sentencias.length
}
