export const APARTADOS_BIBLIOTECA = ['asset', 'contacto', 'credencial', 'dato'] as const
export type ApartadoBiblioteca = (typeof APARTADOS_BIBLIOTECA)[number]

/** One entry of a company's library; the meaning of `titulo` and `valor` depends on the section. */
export type ElementoBiblioteca = {
  id: string
  apartado: ApartadoBiblioteca
  /** Null for the owner's general entries, shown in each of their companies. */
  empresaId: string | null
  duenoId: string | null
  /** Contact name, service, label or file name. */
  titulo: string
  /** Contact role, username or the data itself. */
  valor: string | null
  telefono: string | null
  email: string | null
  enlace: string | null
  notas: string | null
  /** Credentials only; the password itself never leaves main unless asked for. */
  tieneSecreto: boolean
  /** Saved file name, for assets added by hand. */
  archivo: string | null
  origen: 'manual' | 'claude'
  actualizado: number
}

export type ElementoEntrada = {
  id: string | null
  apartado: Exclude<ApartadoBiblioteca, 'asset'>
  empresaId: string
  titulo: string
  valor: string | null
  telefono: string | null
  email: string | null
  enlace: string | null
  notas: string | null
  /** Undefined keeps the stored password; null removes it. */
  secreto?: string | null
}
