/** A device that opens the phone app with Face ID; its public key stays in main. */
export type MovilLlave = { id: string; nombre: string; creada: number; usada: number | null }

export type MovilTailscale = {
  estado: 'sin-instalar' | 'sin-sesion' | 'conectado'
  /** https://<this computer>.<tailnet>.ts.net when signed in. */
  direccion: string | null
  /** Tailscale Serve already carries that address to the phone app. */
  publicado: boolean
}

export type MovilEstado = {
  activo: boolean
  escuchando: boolean
  puerto: number
  error: string | null
  usuario: string | null
  llaves: MovilLlave[]
  /** Minutes the password stays locked after too many misses. */
  bloqueadaMinutos: number
  tailscale: MovilTailscale
}

/** `aviso` carries the Tailscale page to open when Serve still has to be enabled for the tailnet. */
export type MovilPublicado = { estado: MovilEstado; aviso: string | null }
