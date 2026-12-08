import type React from 'react'
import { cn } from '@/lib/class-names'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'

export function Vidrio({
  titulo,
  acciones,
  children,
  className
}: {
  titulo?: string
  acciones?: React.ReactNode
  children: React.ReactNode
  className?: string
}): React.JSX.Element {
  return (
    <section className={cn('arcan-vidrio flex min-w-0 flex-col gap-4 p-5', className)}>
      {titulo || acciones ? (
        <div className="flex items-center justify-between gap-3">
          {titulo ? <h2 className="arcan-titulo text-lg">{titulo}</h2> : <span />}
          {acciones}
        </div>
      ) : null}
      {children}
    </section>
  )
}

export function Etiqueta({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <span className="text-xs font-medium tracking-[0.06em] text-arcan-texto-2 uppercase">
      + {children}
    </span>
  )
}

type Variante = 'principal' | 'secundario' | 'fantasma' | 'peligro'

export function Boton({
  variante = 'secundario',
  className,
  type = 'button',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variante?: Variante }): React.JSX.Element {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-[10px] px-4 text-[13px] transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50',
        variante === 'principal' &&
          'bg-arcan-solido font-semibold tracking-[0.04em] text-arcan-solido-texto uppercase hover:brightness-110',
        variante === 'secundario' &&
          'border border-arcan-borde-fuerte bg-arcan-vidrio font-medium text-foreground hover:bg-arcan-vidrio-alto',
        variante === 'fantasma' &&
          'font-medium text-arcan-texto-2 hover:bg-arcan-vidrio hover:text-foreground',
        variante === 'peligro' &&
          'border border-destructive/40 font-medium text-destructive hover:bg-destructive/10',
        className
      )}
      {...props}
    />
  )
}

const CAMPO =
  'min-h-11 w-full rounded-[10px] border border-arcan-borde-fuerte bg-background/55 px-3 text-sm text-foreground placeholder:text-arcan-texto-3 focus-visible:border-arcan-acento focus-visible:outline-none'

export function Campo({
  etiqueta,
  ayuda,
  id,
  children
}: {
  etiqueta: string
  ayuda?: string
  id: string
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-xs text-arcan-texto-2">
        {etiqueta}
      </label>
      {children}
      {ayuda ? <p className="text-xs text-arcan-texto-3">{ayuda}</p> : null}
    </div>
  )
}

export function Entrada({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>): React.JSX.Element {
  return <input className={cn(CAMPO, className)} {...props} />
}

export function AreaTexto({
  className,
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>): React.JSX.Element {
  return <textarea className={cn(CAMPO, 'min-h-24 py-2.5', className)} {...props} />
}

// Radix reserves the empty value for "nothing chosen", so "" options travel under this key.
const NINGUNO = '__arcan-ninguno__'

export type OpcionSelector = { valor: string; nombre: string }

/** Arcan's dropdown: the app's own list, in the glass style via arcan-brand.css, not the system one. */
export function Selector({
  id,
  value,
  onValueChange,
  opciones,
  className,
  'aria-label': etiqueta
}: {
  id?: string
  value: string
  onValueChange: (valor: string) => void
  opciones: readonly OpcionSelector[]
  className?: string
  'aria-label'?: string
}): React.JSX.Element {
  return (
    <Select value={value || NINGUNO} onValueChange={(v) => onValueChange(v === NINGUNO ? '' : v)}>
      <SelectTrigger id={id} aria-label={etiqueta} data-arcan="selector" className={className}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent position="popper" sideOffset={6} data-arcan="selector">
        {opciones.map((o) => (
          <SelectItem key={o.valor || NINGUNO} value={o.valor || NINGUNO} data-arcan="selector">
            {o.nombre}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

export function Pastilla({
  children,
  activa = false
}: {
  children: React.ReactNode
  activa?: boolean
}): React.JSX.Element {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium',
        activa
          ? 'border-arcan-acento/40 text-arcan-acento'
          : 'border-arcan-borde-fuerte text-arcan-texto-2'
      )}
    >
      {children}
    </span>
  )
}

export function PuntoNuevo(): React.JSX.Element {
  return (
    <span
      role="img"
      aria-label="Mensajes nuevos"
      className="size-2 shrink-0 rounded-full bg-arcan-acento"
    />
  )
}

export function TextoVacio({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <p className="text-sm text-arcan-texto-3">{children}</p>
}

export function Volver({
  children,
  onClick
}: {
  children: React.ReactNode
  onClick: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={onClick}
      className="self-start rounded-md text-sm text-arcan-texto-2 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      ← {children}
    </button>
  )
}
