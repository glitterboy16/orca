import type {
  ContactoRol,
  Empresa,
  EmpresaEntrada,
  EmpresaEstado,
  EmpresaTipo
} from '../../../../../shared/arcan/arcan-tipos'
import { jidDeTelefono, telefonoDeJid } from '../arcan-cliente'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'

export type ContactoBorrador = {
  clave: string
  duenoId: string | null
  nombre: string
  /** The chat picked from WhatsApp; it wins over a typed number. */
  jid: string | null
  /** Name the chat has in Angel's WhatsApp, only while editing. */
  nombreChat: string | null
  telefono: string
  rol: ContactoRol
}

export type ProyectoBorrador = {
  clave: string
  id: string | null
  nombre: string
  rutaLocal: string
  repoUrl: string | null
}

export type Borrador = {
  nombre: string
  tipo: EmpresaTipo
  estado: EmpresaEstado
  direccion: string
  notas: string
  alias: string
  webUrl: string
  tiktokUrl: string
  facebookUrl: string
  instagramUrl: string
  contactos: ContactoBorrador[]
  proyectos: ProyectoBorrador[]
}

export const nuevaClave = (): string => createNonSecureContextUuid()

export const contactoVacio = (rol: ContactoRol): ContactoBorrador => ({
  clave: nuevaClave(),
  duenoId: null,
  nombre: '',
  jid: null,
  nombreChat: null,
  telefono: '',
  rol
})

export function borradorVacio(tipo: EmpresaTipo): Borrador {
  return {
    nombre: '',
    tipo,
    estado: 'sin_empezar',
    direccion: '',
    notas: '',
    alias: '',
    webUrl: '',
    tiktokUrl: '',
    facebookUrl: '',
    instagramUrl: '',
    contactos: [contactoVacio('dueno')],
    proyectos: []
  }
}

export function borradorDe(empresa: Empresa): Borrador {
  return {
    nombre: empresa.nombre,
    tipo: empresa.tipo,
    estado: empresa.estado,
    direccion: empresa.direccion ?? '',
    notas: empresa.notas ?? '',
    alias: empresa.alias.join(', '),
    webUrl: empresa.webUrl ?? '',
    tiktokUrl: empresa.tiktokUrl ?? '',
    facebookUrl: empresa.facebookUrl ?? '',
    instagramUrl: empresa.instagramUrl ?? '',
    contactos:
      empresa.contactos.length > 0
        ? empresa.contactos.map((c) => ({
            clave: nuevaClave(),
            duenoId: c.duenoId,
            nombre: c.nombre,
            jid: c.whatsappJid,
            nombreChat: null,
            telefono: c.whatsappJid?.endsWith('@g.us') ? '' : telefonoDeJid(c.whatsappJid),
            rol: c.rol
          }))
        : [contactoVacio('dueno')],
    proyectos: empresa.proyectos.map((p) => ({
      clave: nuevaClave(),
      id: p.id,
      nombre: p.nombre,
      rutaLocal: p.rutaLocal ?? '',
      repoUrl: p.repoUrl
    }))
  }
}

function conHttps(url: string): string | null {
  const limpia = url.trim()
  if (!limpia) {
    return null
  }
  return /^https?:\/\//i.test(limpia) ? limpia : `https://${limpia}`
}

/** Turns the draft into what main stores, or explains in Spanish what is missing. */
export function validarBorrador(
  borrador: Borrador,
  bovedaId: string,
  id: string | null
): { entrada: EmpresaEntrada } | { error: string } {
  if (!borrador.nombre.trim()) {
    return { error: 'Falta el nombre de la empresa.' }
  }
  const contactos: EmpresaEntrada['contactos'] = []
  for (const c of borrador.contactos) {
    const nombre = c.nombre.trim()
    const telefono = c.telefono.trim()
    if (!nombre && !telefono && !c.jid && !c.duenoId) {
      continue
    }
    if (!nombre) {
      return { error: 'Cada contacto necesita un nombre.' }
    }
    const jid = c.jid ?? (telefono ? jidDeTelefono(telefono) : null)
    if (!c.jid && telefono && !jid) {
      return {
        error: `El número de WhatsApp de ${nombre} no parece válido. Ponlo con el prefijo del país delante.`
      }
    }
    contactos.push({ duenoId: c.duenoId, nombre, whatsappJid: jid, rol: c.rol })
  }
  return {
    entrada: {
      id,
      bovedaId,
      nombre: borrador.nombre.trim(),
      tipo: borrador.tipo,
      estado: borrador.estado,
      direccion: borrador.direccion.trim() || null,
      notas: borrador.notas.trim() || null,
      webUrl: conHttps(borrador.webUrl),
      tiktokUrl: conHttps(borrador.tiktokUrl),
      facebookUrl: conHttps(borrador.facebookUrl),
      instagramUrl: conHttps(borrador.instagramUrl),
      contactos,
      alias: borrador.alias
        .split(',')
        .map((a) => a.trim())
        .filter(Boolean),
      proyectos: borrador.proyectos
        .filter((p) => p.rutaLocal.trim())
        .map((p) => ({
          id: p.id,
          nombre: p.nombre,
          rutaLocal: p.rutaLocal.trim(),
          repoUrl: p.repoUrl
        }))
    }
  }
}
