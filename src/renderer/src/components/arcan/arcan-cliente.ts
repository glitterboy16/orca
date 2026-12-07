import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ArcanMetodo, ArcanMetodos } from '../../../../shared/arcan/arcan-ipc'
import type {
  Empresa,
  EmpresaEntrada,
  EmpresaEstado,
  EmpresaTipo
} from '../../../../shared/arcan/arcan-tipos'

type Params<M extends ArcanMetodo> = ArcanMetodos[M]['params'] extends void
  ? []
  : [ArcanMetodos[M]['params']]

export async function llamar<M extends ArcanMetodo>(
  metodo: M,
  ...params: Params<M>
): Promise<ArcanMetodos[M]['result']> {
  const respuesta = await window.api.arcan.invocar(metodo, ...params)
  if (!respuesta.ok) {
    throw new Error(respuesta.error)
  }
  return respuesta.valor
}

export function mensajeDeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

type EstadoCarga<T> = { clave: string | null; datos: T | undefined; error: string | null }

/** Loads `cargar()` for `clave` and reloads whenever main reports that Arcan's data changed. */
export function useDatosArcan<T>(
  clave: string | null,
  cargar: () => Promise<T>
): { datos: T | undefined; error: string | null; recargar: () => void } {
  const cargarRef = useRef(cargar)
  useLayoutEffect(() => {
    cargarRef.current = cargar
  })
  const [version, setVersion] = useState(0)
  const [estado, setEstado] = useState<EstadoCarga<T>>({
    clave: null,
    datos: undefined,
    error: null
  })
  const recargar = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => window.api.arcan.alEvento(recargar), [recargar])

  useEffect(() => {
    if (clave === null) {
      return
    }
    let vigente = true
    cargarRef.current().then(
      (datos) => {
        if (vigente) {
          setEstado({ clave, datos, error: null })
        }
      },
      (error: unknown) => {
        if (vigente) {
          setEstado({ clave, datos: undefined, error: mensajeDeError(error) })
        }
      }
    )
    return () => {
      vigente = false
    }
  }, [clave, version])

  const actual = estado.clave === clave
  return {
    datos: actual ? estado.datos : undefined,
    error: actual ? estado.error : null,
    recargar
  }
}

export const TIPOS: { valor: EmpresaTipo; nombre: string; grupo: string }[] = [
  { valor: 'bar', nombre: 'Bar', grupo: 'Bares' },
  { valor: 'bazar', nombre: 'Bazar', grupo: 'Bazares' },
  { valor: 'otro', nombre: 'Otro', grupo: 'Otros' }
]

export const ESTADOS: { valor: EmpresaEstado; nombre: string }[] = [
  { valor: 'sin_empezar', nombre: 'Sin empezar' },
  { valor: 'en_curso', nombre: 'En curso' },
  { valor: 'publicado', nombre: 'Publicado' }
]

export const nombreTipo = (tipo: EmpresaTipo): string =>
  TIPOS.find((t) => t.valor === tipo)?.nombre ?? 'Otro'

export const grupoTipo = (tipo: EmpresaTipo): string =>
  TIPOS.find((t) => t.valor === tipo)?.grupo ?? 'Otros'

export const nombreEstado = (estado: EmpresaEstado): string =>
  ESTADOS.find((e) => e.valor === estado)?.nombre ?? 'Sin empezar'

const SUFIJO_JID = '@s.whatsapp.net'

/** WhatsApp ids are the full international number; spaces, dashes and the plus sign are dropped. */
export function jidDeTelefono(telefono: string): string | null {
  const digitos = telefono.replace(/\D/g, '')
  return digitos.length >= 6 ? `${digitos}${SUFIJO_JID}` : null
}

export function telefonoDeJid(jid: string | null): string {
  if (!jid) {
    return ''
  }
  if (jid.endsWith('@g.us')) {
    return 'Grupo'
  }
  const numero = jid.split('@')[0] ?? ''
  return /^\d+$/.test(numero) ? `+${numero}` : jid
}

export function aEntrada(empresa: Empresa): EmpresaEntrada {
  return {
    id: empresa.id,
    bovedaId: empresa.bovedaId,
    nombre: empresa.nombre,
    tipo: empresa.tipo,
    direccion: empresa.direccion,
    estado: empresa.estado,
    notas: empresa.notas,
    webUrl: empresa.webUrl,
    tiktokUrl: empresa.tiktokUrl,
    facebookUrl: empresa.facebookUrl,
    instagramUrl: empresa.instagramUrl,
    contactos: empresa.contactos.map((c) => ({ ...c })),
    alias: [...empresa.alias],
    proyectos: empresa.proyectos.map((p) => ({
      id: p.id,
      nombre: p.nombre,
      rutaLocal: p.rutaLocal,
      repoUrl: p.repoUrl
    }))
  }
}
