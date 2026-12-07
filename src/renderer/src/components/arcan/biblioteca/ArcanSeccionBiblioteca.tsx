import { useState } from 'react'
import { Copy, Eye, EyeOff, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import type {
  ElementoBiblioteca,
  ElementoEntrada
} from '../../../../../shared/arcan/arcan-biblioteca-tipos'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { llamar, mensajeDeError } from '../arcan-cliente'
import { AreaTexto, Boton, Campo, Entrada, TextoVacio } from '../arcan-ui'

type Apartado = ElementoEntrada['apartado']
type CampoTexto = 'titulo' | 'valor' | 'telefono' | 'email' | 'enlace' | 'notas'
type Definicion = { campo: CampoTexto | 'secreto'; etiqueta: string; largo?: boolean }

export const SECCIONES: Record<Apartado, { nombre: string; nuevo: string; campos: Definicion[] }> =
  {
    contacto: {
      nombre: 'Contactos',
      nuevo: 'Añadir contacto',
      campos: [
        { campo: 'titulo', etiqueta: 'Nombre' },
        { campo: 'valor', etiqueta: 'Papel (proveedor, gestor, camarero…)' },
        { campo: 'telefono', etiqueta: 'Teléfono' },
        { campo: 'email', etiqueta: 'Email' },
        { campo: 'notas', etiqueta: 'Notas', largo: true }
      ]
    },
    credencial: {
      nombre: 'Credenciales',
      nuevo: 'Añadir credencial',
      campos: [
        { campo: 'titulo', etiqueta: 'Servicio (Instagram, hosting, dominio…)' },
        { campo: 'valor', etiqueta: 'Usuario o email' },
        { campo: 'secreto', etiqueta: 'Contraseña' },
        { campo: 'enlace', etiqueta: 'Dirección para entrar' },
        { campo: 'notas', etiqueta: 'Notas', largo: true }
      ]
    },
    dato: {
      nombre: 'Datos',
      nuevo: 'Añadir dato',
      campos: [
        { campo: 'titulo', etiqueta: 'Qué es (horario, CIF, colores, enlace…)' },
        { campo: 'valor', etiqueta: 'Valor', largo: true },
        { campo: 'notas', etiqueta: 'Notas', largo: true }
      ]
    }
  }

type Borrador = Record<CampoTexto, string> & { secreto: string; cambiarSecreto: boolean }

function borradorDe(elemento: ElementoBiblioteca | null): Borrador {
  return {
    titulo: elemento?.titulo ?? '',
    valor: elemento?.valor ?? '',
    telefono: elemento?.telefono ?? '',
    email: elemento?.email ?? '',
    enlace: elemento?.enlace ?? '',
    notas: elemento?.notas ?? '',
    secreto: '',
    cambiarSecreto: !elemento?.tieneSecreto
  }
}

function Formulario({
  apartado,
  empresaId,
  elemento,
  onListo
}: {
  apartado: Apartado
  empresaId: string
  elemento: ElementoBiblioteca | null
  onListo: () => void
}): React.JSX.Element {
  const [borrador, setBorrador] = useState(() => borradorDe(elemento))
  const [guardando, setGuardando] = useState(false)
  const poner = (campo: CampoTexto | 'secreto', valor: string): void =>
    setBorrador((b) => ({ ...b, [campo]: valor }))

  const guardar = async (): Promise<void> => {
    if (!borrador.titulo.trim()) {
      toast.error('Falta el primer campo.')
      return
    }
    setGuardando(true)
    try {
      await llamar('biblioteca.guardar', {
        id: elemento?.id ?? null,
        apartado,
        empresaId,
        titulo: borrador.titulo,
        valor: borrador.valor,
        telefono: borrador.telefono,
        email: borrador.email,
        enlace: borrador.enlace,
        notas: borrador.notas,
        ...(apartado === 'credencial' && borrador.cambiarSecreto
          ? { secreto: borrador.secreto || null }
          : {})
      })
      onListo()
    } catch (e) {
      toast.error(`No se ha guardado: ${mensajeDeError(e)}`)
    }
    setGuardando(false)
  }

  return (
    <form
      className="flex flex-col gap-4 rounded-[10px] border border-arcan-borde-fuerte p-4"
      onSubmit={(e) => {
        e.preventDefault()
        void guardar()
      }}
    >
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {SECCIONES[apartado].campos.map((d, i) => {
          const id = `arcan-biblioteca-${apartado}-${d.campo}`
          if (d.campo === 'secreto') {
            return (
              <Campo
                key={d.campo}
                etiqueta={d.etiqueta}
                id={id}
                ayuda="Se guarda cifrada y solo en este ordenador."
              >
                {borrador.cambiarSecreto ? (
                  <Entrada
                    id={id}
                    type="password"
                    autoComplete="new-password"
                    value={borrador.secreto}
                    maxLength={2000}
                    onChange={(e) => poner('secreto', e.target.value)}
                  />
                ) : (
                  <Boton
                    id={id}
                    variante="secundario"
                    onClick={() => setBorrador((b) => ({ ...b, cambiarSecreto: true }))}
                  >
                    Cambiar la contraseña guardada
                  </Boton>
                )}
              </Campo>
            )
          }
          const campo = d.campo
          return (
            <div key={campo} className={d.largo ? 'md:col-span-2' : undefined}>
              <Campo etiqueta={d.etiqueta} id={id}>
                {d.largo ? (
                  <AreaTexto
                    id={id}
                    value={borrador[campo]}
                    maxLength={4000}
                    onChange={(e) => poner(campo, e.target.value)}
                  />
                ) : (
                  <Entrada
                    id={id}
                    autoFocus={i === 0}
                    value={borrador[campo]}
                    maxLength={campo === 'enlace' ? 2000 : 300}
                    onChange={(e) => poner(campo, e.target.value)}
                  />
                )}
              </Campo>
            </div>
          )
        })}
      </div>
      <div className="flex gap-2">
        <Boton variante="principal" type="submit" disabled={guardando}>
          Guardar
        </Boton>
        <Boton variante="fantasma" onClick={onListo}>
          Cancelar
        </Boton>
      </div>
    </form>
  )
}

function Secreto({
  elemento,
  empresaId
}: {
  elemento: ElementoBiblioteca
  empresaId: string
}): React.JSX.Element | null {
  const [visible, setVisible] = useState<string | null>(null)
  if (!elemento.tieneSecreto) {
    return null
  }
  const params = { id: elemento.id, empresaId }
  return (
    <span className="flex items-center gap-1">
      <code className="rounded bg-arcan-vidrio px-1.5 py-0.5 text-xs">{visible ?? '••••••••'}</code>
      <Boton
        variante="fantasma"
        className="min-h-8 px-2"
        aria-label={visible ? 'Ocultar contraseña' : 'Ver contraseña'}
        onClick={() =>
          visible
            ? setVisible(null)
            : void llamar('biblioteca.revelar', params).then(setVisible, (e: unknown) =>
                toast.error(mensajeDeError(e))
              )
        }
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </Boton>
      <Boton
        variante="fantasma"
        className="min-h-8 px-2"
        aria-label="Copiar contraseña"
        onClick={() =>
          void llamar('biblioteca.copiar', params).then(
            () => toast.success('Contraseña copiada. Se borra del portapapeles en 45 segundos.'),
            (e: unknown) => toast.error(mensajeDeError(e))
          )
        }
      >
        <Copy className="size-4" />
      </Boton>
    </span>
  )
}

function Fila({
  elemento,
  empresaId,
  onEditar
}: {
  elemento: ElementoBiblioteca
  empresaId: string
  onEditar: () => void
}): React.JSX.Element {
  const [confirmar, setConfirmar] = useState(false)
  const detalles = [elemento.valor, elemento.telefono, elemento.email].filter(Boolean)
  return (
    <li className="flex flex-col gap-1.5 py-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <span className="text-sm font-medium break-words">{elemento.titulo}</span>
          {detalles.length > 0 ? (
            <span className="text-sm break-words whitespace-pre-line text-arcan-texto-2">
              {detalles.join(' · ')}
            </span>
          ) : null}
        </div>
        <span className="flex shrink-0 items-center gap-1">
          {elemento.origen === 'claude' ? (
            <span className="text-xs text-arcan-texto-3">del chat</span>
          ) : null}
          {elemento.empresaId === null ? (
            <span className="text-xs text-arcan-texto-3">· general del dueño</span>
          ) : null}
          <Boton
            variante="fantasma"
            className="min-h-8 px-2"
            aria-label="Editar"
            onClick={onEditar}
          >
            <Pencil className="size-4" />
          </Boton>
          {confirmar ? (
            <>
              <Boton
                variante="peligro"
                className="min-h-8 px-2"
                onClick={() =>
                  void llamar('biblioteca.borrar', { id: elemento.id, empresaId }).catch(
                    (e: unknown) => toast.error(mensajeDeError(e))
                  )
                }
              >
                Borrar
              </Boton>
              <Boton
                variante="fantasma"
                className="min-h-8 px-2"
                onClick={() => setConfirmar(false)}
              >
                No
              </Boton>
            </>
          ) : (
            <Boton
              variante="fantasma"
              className="min-h-8 px-2"
              aria-label="Borrar"
              onClick={() => setConfirmar(true)}
            >
              <Trash2 className="size-4" />
            </Boton>
          )}
        </span>
      </div>
      {elemento.apartado === 'credencial' ? (
        <div className="flex flex-wrap items-center gap-3">
          <Secreto elemento={elemento} empresaId={empresaId} />
          {elemento.enlace ? (
            <button
              type="button"
              className="truncate text-xs text-arcan-acento underline-offset-4 hover:underline"
              onClick={() =>
                openAppHttpLink(
                  /^https?:\/\//i.test(elemento.enlace ?? '')
                    ? (elemento.enlace ?? '')
                    : `https://${elemento.enlace}`,
                  { destination: 'system' }
                )
              }
            >
              {elemento.enlace}
            </button>
          ) : null}
        </div>
      ) : null}
      {elemento.notas ? (
        <p className="text-xs break-words whitespace-pre-line text-arcan-texto-3">
          {elemento.notas}
        </p>
      ) : null}
    </li>
  )
}

export function ArcanSeccionBiblioteca({
  apartado,
  empresaId,
  elementos
}: {
  apartado: Apartado
  empresaId: string
  elementos: ElementoBiblioteca[]
}): React.JSX.Element {
  // An element id, or 'nuevo' for the add form.
  const [editando, setEditando] = useState<string | null>(null)
  const seccion = SECCIONES[apartado]
  return (
    <div className="flex flex-col gap-3">
      {editando === 'nuevo' ? (
        <Formulario
          apartado={apartado}
          empresaId={empresaId}
          elemento={null}
          onListo={() => setEditando(null)}
        />
      ) : (
        <Boton className="self-start" onClick={() => setEditando('nuevo')}>
          + {seccion.nuevo}
        </Boton>
      )}
      {elementos.length === 0 && editando !== 'nuevo' ? (
        <TextoVacio>
          Aún no hay {seccion.nombre.toLowerCase()}. Añádelos tú o pulsa «Actualizar mensajes» y
          Claude saca los que haya en el chat.
        </TextoVacio>
      ) : null}
      <ul className="flex flex-col divide-y divide-arcan-borde">
        {elementos.map((e) =>
          editando === e.id ? (
            <li key={e.id} className="py-3">
              <Formulario
                apartado={apartado}
                empresaId={empresaId}
                elemento={e}
                onListo={() => setEditando(null)}
              />
            </li>
          ) : (
            <Fila
              key={e.id}
              elemento={e}
              empresaId={empresaId}
              onEditar={() => setEditando(e.id)}
            />
          )
        )}
      </ul>
    </div>
  )
}
