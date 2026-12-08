// Daily review, once per calendar day when WhatsApp connects: saves every chat whose name has the
// chosen words, brings what arrived while the computer was off, and lets Claude refresh the
// summary and library of the companies with new messages. Still read-only towards WhatsApp.
import { arcanServicio, emitirEvento } from '../arcan-servicio'
import { arcanWhatsapp } from './arcan-whatsapp'
import { chatsQueCoinciden, palabrasDe } from './arcan-whatsapp-chats'

// Lets the first capture after connecting settle before history loads queue behind it.
const ESPERA_TRAS_CONECTAR = 60_000
// A failed review retries, spacing out, instead of waiting for tomorrow.
const REINTENTO_MINIMO = 15 * 60_000
const REINTENTO_MAXIMO = 4 * 3_600_000

let vigilando = false

function mismoDia(a: number, b: number): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString()
}

function plural(n: number, uno: string, varios: string): string {
  return `${n} ${n === 1 ? uno : varios}`
}

/** A review that failed keeps the day open, so the next check tries again. */
async function guardarResultado(texto: string, terminado: boolean): Promise<void> {
  const db = await arcanWhatsapp.baseDatos()
  if (terminado) {
    await db.ponerMeta('ultimo_repaso', String(Date.now()))
  }
  await db.ponerMeta('repaso_resultado', texto)
}

/** Saves matching chats as contacts with no company yet. Returns how many were new. */
async function guardarChatsFiltrados(): Promise<number> {
  const palabras = palabrasDe((await arcanServicio.ajustesWhatsapp()).guardarSiContiene)
  if (palabras.length === 0) {
    return 0
  }
  const chats = chatsQueCoinciden(await arcanWhatsapp.chats(), palabras)
  const nuevos = await (await arcanServicio.repositorio()).anadirDuenos(chats)
  if (nuevos > 0) {
    arcanWhatsapp.olvidarContactos()
    emitirEvento({ tipo: 'datos-cambiados' })
  }
  return nuevos
}

/** Only contacts in at least one company: Claude's summary is split by company. */
async function actualizarResumenes(): Promise<{ hechos: number; error: string | null }> {
  const repo = await arcanServicio.repositorio()
  const db = await arcanWhatsapp.baseDatos()
  const conEmpresa = [...new Set((await repo.contactosDeEmpresas()).map((c) => c.duenoId))]
  const pendientes = await db.sinResumir(conEmpresa)
  const { actualizarResumen } = await import('../resumenes/arcan-resumenes')
  let hechos = 0
  for (const duenoId of conEmpresa) {
    if ((pendientes.get(duenoId) ?? 0) === 0) {
      continue
    }
    try {
      await actualizarResumen(duenoId)
      hechos += 1
    } catch (error) {
      // Claude missing or signed out fails the same way for everyone: stop asking.
      return { hechos, error: error instanceof Error ? error.message : String(error) }
    }
  }
  return { hechos, error: null }
}

export async function repasar(): Promise<void> {
  if (arcanWhatsapp.repasoEnCurso) {
    return
  }
  if (!arcanWhatsapp.conectado()) {
    throw new Error('WhatsApp no está conectado. Vincúlalo y el repaso se hace solo.')
  }
  arcanWhatsapp.repasoEnCurso = true
  emitirEvento({ tipo: 'datos-cambiados' })
  try {
    const nuevos = await guardarChatsFiltrados()
    const { nuevos: mensajes, sinChat } = await arcanWhatsapp.sincronizar(null, {
      soloLoNuevo: true
    })
    const resumenes = await actualizarResumenes()
    const partes = [
      plural(nuevos, 'chat nuevo guardado', 'chats nuevos guardados'),
      plural(mensajes, 'mensaje nuevo', 'mensajes nuevos'),
      plural(resumenes.hechos, 'resumen actualizado', 'resúmenes actualizados')
    ]
    if (sinChat.length > 0) {
      partes.push(`sin chat en WhatsApp: ${sinChat.slice(0, 5).join(', ')}`)
    }
    if (resumenes.error) {
      partes.push(`Claude no ha podido terminar: ${resumenes.error}`)
    }
    await guardarResultado(partes.join(' · '), true)
  } catch (error) {
    await guardarResultado(
      `No se ha terminado: ${error instanceof Error ? error.message : String(error)}`,
      false
    )
    throw error
  } finally {
    arcanWhatsapp.repasoEnCurso = false
    emitirEvento({ tipo: 'datos-cambiados' })
  }
}

async function repasarSiToca(): Promise<void> {
  if (arcanWhatsapp.repasoEnCurso || !arcanWhatsapp.conectado()) {
    return
  }
  const ultimo = await (await arcanWhatsapp.baseDatos()).leerMeta('ultimo_repaso')
  if (ultimo && mismoDia(Number(ultimo), Date.now())) {
    return
  }
  await repasar()
}

/** Just past local midnight, so an idle computer wakes once a day rather than every half hour. */
function hastaElCambioDeDia(ahora = Date.now()): number {
  const manana = new Date(ahora)
  manana.setHours(24, 1, 0, 0)
  return manana.getTime() - ahora
}

/** On connect and at each day change, so a computer left on still gets one review per day. */
export function vigilarRepaso(): void {
  if (vigilando) {
    return
  }
  vigilando = true
  let reintento = REINTENTO_MINIMO
  const intentar = (): void => {
    repasarSiToca().then(
      () => {
        reintento = REINTENTO_MINIMO
      },
      (error: unknown) => {
        console.warn('[arcan] Daily review failed:', error)
        setTimeout(intentar, reintento).unref()
        reintento = Math.min(reintento * 2, REINTENTO_MAXIMO)
      }
    )
  }
  const alCambiarElDia = (): void => {
    intentar()
    setTimeout(alCambiarElDia, hastaElCambioDeDia()).unref()
  }
  arcanWhatsapp.alConectar(() => setTimeout(intentar, ESPERA_TRAS_CONECTAR))
  setTimeout(alCambiarElDia, hastaElCambioDeDia()).unref()
}
