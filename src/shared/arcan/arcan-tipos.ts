export const EMPRESA_TIPOS = ['bar', 'bazar', 'otro'] as const
export type EmpresaTipo = (typeof EMPRESA_TIPOS)[number]

export const EMPRESA_ESTADOS = ['sin_empezar', 'en_curso', 'publicado'] as const
export type EmpresaEstado = (typeof EMPRESA_ESTADOS)[number]

export const CONTACTO_ROLES = ['dueno', 'encargado'] as const
export type ContactoRol = (typeof CONTACTO_ROLES)[number]
export const ARCAN_REDES = ['instagram', 'facebook', 'tiktok'] as const
export type ArcanRed = (typeof ARCAN_REDES)[number]
/** Whether the company's browser profile holds a signed-in session for each network. */
export type ArcanSesiones = Record<ArcanRed, boolean>

export type Boveda = {
  id: string
  nombre: string
  creada: number
}

export type BovedaResumen = Boveda & {
  empresas: number
  conMensajesNuevos: number
  tareasPendientes: number
}

export type Dueno = {
  id: string
  nombre: string
  whatsappJid: string | null
  notas: string | null
}

export type EmpresaFila = {
  id: string
  bovedaId: string
  nombre: string
  tipo: EmpresaTipo
  estado: EmpresaEstado
  duenoId: string | null
  duenoNombre: string | null
  mensajesNuevos: boolean
}

export type Contacto = {
  duenoId: string
  nombre: string
  whatsappJid: string | null
  rol: ContactoRol
}

export type Proyecto = {
  id: string
  empresaId: string
  nombre: string
  rutaLocal: string | null
  repoUrl: string | null
}

export type Tarea = {
  id: string
  empresaId: string
  texto: string
  hecha: boolean
  creada: number
}

export type TareaConEmpresa = Tarea & { empresaNombre: string }

export type Empresa = {
  id: string
  bovedaId: string
  nombre: string
  tipo: EmpresaTipo
  direccion: string | null
  estado: EmpresaEstado
  notas: string | null
  webUrl: string | null
  tiktokUrl: string | null
  facebookUrl: string | null
  instagramUrl: string | null
  contactos: Contacto[]
  alias: string[]
  proyectos: Proyecto[]
  tareas: Tarea[]
  /** Other companies run by this company's owner, across every vault. */
  otrasDelDueno: { id: string; nombre: string; bovedaId: string }[]
}

/** A contact in the form: an existing person (`duenoId`) or a new one (`nombre`). */
export type ContactoEntrada = {
  duenoId: string | null
  nombre: string
  whatsappJid: string | null
  rol: ContactoRol
}

export type ProyectoEntrada = {
  id: string | null
  nombre: string
  rutaLocal: string | null
  repoUrl: string | null
}

export type EmpresaEntrada = {
  id: string | null
  bovedaId: string
  nombre: string
  tipo: EmpresaTipo
  direccion: string | null
  estado: EmpresaEstado
  notas: string | null
  webUrl: string | null
  tiktokUrl: string | null
  facebookUrl: string | null
  instagramUrl: string | null
  contactos: ContactoEntrada[]
  alias: string[]
  proyectos: ProyectoEntrada[]
}

export type ArcanAlmacen =
  | { tipo: 'local'; ruta: string }
  | { tipo: 'turso'; url: string; error: string | null }

export type ArcanEstado = {
  almacen: ArcanAlmacen
  ultimaBovedaId: string | null
}
