import type { Empresa } from '../../../shared/arcan/arcan-tipos'
import type { ResumenDueno } from '../../../shared/arcan/arcan-whatsapp-tipos'
import { arcanServicio, emitirEvento } from '../arcan-servicio'
import { conocidosPara, mezclarDeClaude } from '../biblioteca/arcan-biblioteca-claude'
import { arcanWhatsapp } from '../whatsapp/arcan-whatsapp'
import { ejecutarClaude } from './arcan-claude'
import {
  construirPrompt,
  leerRespuesta,
  loteQueCabe,
  MAXIMO_MENSAJES,
  type EmpresaParaResumen
} from './arcan-resumen-prompt'

const enCurso = new Map<string, Promise<ResumenDueno>>()
const MAXIMO_RONDAS = 5

export async function obtenerResumenes(duenoIds: readonly string[]): Promise<ResumenDueno[]> {
  const db = await arcanWhatsapp.baseDatos()
  const [filas, pendientes] = await Promise.all([db.resumenes(duenoIds), db.sinResumir(duenoIds)])
  return duenoIds.map((duenoId) => {
    const porEmpresa: Record<string, string> = {}
    let general: (typeof filas)[number] | undefined
    for (const f of filas) {
      if (f.duenoId !== duenoId) {
        continue
      }
      if (f.empresaId === null) {
        general = f
      } else if (f.texto) {
        porEmpresa[f.empresaId] = f.texto
      }
    }
    return {
      duenoId,
      porEmpresa,
      general: general?.texto || null,
      hastaTs: general?.hastaTs ?? null,
      generadoTs: general?.generadoTs ?? null,
      sinResumir: pendientes.get(duenoId) ?? 0
    }
  })
}

function paraResumen(empresa: Empresa, duenoId: string): EmpresaParaResumen {
  return {
    id: empresa.id,
    nombre: empresa.nombre,
    tipo: empresa.tipo,
    direccion: empresa.direccion,
    alias: empresa.alias,
    rol: empresa.contactos.find((c) => c.duenoId === duenoId)?.rol ?? 'dueno'
  }
}

async function generar(duenoId: string): Promise<ResumenDueno> {
  const repo = await arcanServicio.repositorio()
  const db = await arcanWhatsapp.baseDatos()
  const dueno = (await repo.listarDuenos()).find((d) => d.id === duenoId)
  if (!dueno) {
    throw new Error('Ese contacto ya no existe.')
  }
  const ids = new Set(
    (await repo.contactosDeEmpresas()).filter((c) => c.duenoId === duenoId).map((c) => c.empresaId)
  )
  const empresas = (await Promise.all([...ids].map((id) => repo.obtenerEmpresa(id))))
    .filter((e): e is Empresa => e !== null)
    .map((e) => paraResumen(e, duenoId))
  const empresaIds = empresas.map((e) => e.id)
  let [actual] = await obtenerResumenes([duenoId])
  // Long histories go oldest first in a few rounds; the rest waits for the next click.
  for (let ronda = 0; ronda < MAXIMO_RONDAS; ronda += 1) {
    const { mensajes } = await db.mensajesDesde(duenoId, actual.hastaTs ?? 0, MAXIMO_MENSAJES)
    const lote = loteQueCabe(mensajes, dueno.nombre)
    const ultimo = lote.at(-1)
    if (!ultimo) {
      break
    }
    const salida = await ejecutarClaude(
      construirPrompt({
        contacto: dueno.nombre,
        empresas,
        anterior: actual,
        mensajes: lote,
        conocidos: await conocidosPara(empresaIds, duenoId)
      })
    )
    const { porEmpresa, general, biblioteca } = leerRespuesta(salida, empresas)
    await mezclarDeClaude(duenoId, empresaIds, biblioteca)
    await db.guardarResumen(duenoId, porEmpresa, general, ultimo.ts, Date.now())
    ;[actual] = await obtenerResumenes([duenoId])
    emitirEvento({ tipo: 'datos-cambiados' })
  }
  return actual
}

/** One run per contact at a time: a second click joins the run already going. */
export function actualizarResumen(duenoId: string): Promise<ResumenDueno> {
  const previo = enCurso.get(duenoId)
  if (previo) {
    return previo
  }
  const tarea = generar(duenoId).finally(() => enCurso.delete(duenoId))
  enCurso.set(duenoId, tarea)
  return tarea
}
