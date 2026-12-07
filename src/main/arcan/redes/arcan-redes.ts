import { session } from 'electron'
import { browserSessionRegistry } from '../../browser/sessions/profiles/browser-session-registry'
import type { ArcanRed, ArcanSesiones } from '../../../shared/arcan/arcan-tipos'

// A signed-in account leaves this cookie; Arcan only reads whether it exists, never its value.
const COOKIE_DE_SESION: Record<ArcanRed, { url: string; nombre: string }> = {
  instagram: { url: 'https://www.instagram.com', nombre: 'sessionid' },
  facebook: { url: 'https://www.facebook.com', nombre: 'c_user' },
  tiktok: { url: 'https://www.tiktok.com', nombre: 'sessionid' }
}

const SIN_SESION: ArcanSesiones = { instagram: false, facebook: false, tiktok: false }

/** The company's own browser profile, created the first time it is needed. */
export async function asegurarPerfil(
  perfilId: string | null,
  nombreEmpresa: string
): Promise<{ perfilId: string; particion: string }> {
  const existente = perfilId ? browserSessionRegistry.getProfile(perfilId) : null
  if (existente) {
    return { perfilId: existente.id, particion: existente.partition }
  }
  const nuevo = await browserSessionRegistry.createProfile('isolated', `Arcan · ${nombreEmpresa}`)
  if (!nuevo) {
    throw new Error('No se ha podido crear el perfil de navegador de esta empresa.')
  }
  return { perfilId: nuevo.id, particion: nuevo.partition }
}

export async function borrarPerfil(perfilId: string): Promise<void> {
  if (browserSessionRegistry.getProfile(perfilId)) {
    await browserSessionRegistry.deleteProfile(perfilId)
  }
}

export async function leerSesiones(perfilId: string | null): Promise<ArcanSesiones> {
  const perfil = perfilId ? browserSessionRegistry.getProfile(perfilId) : null
  if (!perfil) {
    return SIN_SESION
  }
  const cookies = session.fromPartition(perfil.partition).cookies
  const ahora = Date.now() / 1000
  const entradas = await Promise.all(
    Object.entries(COOKIE_DE_SESION).map(async ([red, { url, nombre }]) => {
      const encontradas = await cookies.get({ url, name: nombre }).catch(() => [])
      const viva = encontradas.some(
        (c) => c.value !== '' && (c.expirationDate === undefined || c.expirationDate > ahora)
      )
      return [red, viva] as const
    })
  )
  return { ...SIN_SESION, ...Object.fromEntries(entradas) }
}
