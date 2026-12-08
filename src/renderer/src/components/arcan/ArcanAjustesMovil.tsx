import { useEffect, useState } from 'react'
import QRCodeBrowser from 'qrcode/lib/browser'
import { toast } from 'sonner'
import type { MovilEstado } from '../../../../shared/arcan/arcan-movil-tipos'
import { llamar, mensajeDeError, useDatosArcan } from './arcan-cliente'
import { Boton, Campo, Entrada, Pastilla, TextoVacio, Vidrio } from './arcan-ui'
import { fechaCorta } from './whatsapp/arcan-whatsapp-cliente'

function useQr(texto: string | null): string | null {
  const [qr, setQr] = useState<{ texto: string; url: string } | null>(null)
  useEffect(() => {
    if (!texto) {
      return
    }
    let vigente = true
    QRCodeBrowser.toDataURL(texto, { errorCorrectionLevel: 'M', margin: 3, width: 200 }).then(
      (url) => vigente && setQr({ texto, url }),
      () => undefined
    )
    return () => {
      vigente = false
    }
  }, [texto])
  return qr && qr.texto === texto ? qr.url : null
}

export function ArcanAjustesMovil(): React.JSX.Element {
  const { datos, error, recargar } = useDatosArcan('movil', () => llamar('movil.estado'))
  const [estado, setEstado] = useState<MovilEstado | null>(null)
  const actual = estado ?? datos ?? null
  const [ocupado, setOcupado] = useState(false)

  const ejecutar = async (accion: () => Promise<MovilEstado>, hecho?: string): Promise<void> => {
    setOcupado(true)
    try {
      setEstado(await accion())
      if (hecho) {
        toast.success(hecho)
      }
    } catch (e) {
      toast.error(mensajeDeError(e))
    }
    setOcupado(false)
  }

  return (
    <Vidrio
      titulo="Acceso desde el móvil"
      acciones={
        actual ? (
          <Pastilla activa={actual.escuchando}>
            {actual.escuchando ? 'Encendido' : 'Apagado'}
          </Pastilla>
        ) : null
      }
    >
      {error ? <TextoVacio>No he podido leer el acceso: {error}</TextoVacio> : null}
      <p className="text-sm text-arcan-texto-2">
        Arcan en el móvil, como una app: empresas, mensajes, resúmenes, tareas y el repaso. Solo
        llegan tus dispositivos de Tailscale, y además piden tu usuario y contraseña o Face ID.
      </p>
      {actual ? (
        <>
          <Credenciales
            estado={actual}
            ocupado={ocupado}
            onGuardar={(usuario, clave) =>
              ejecutar(
                () => llamar('movil.credenciales', { usuario, clave }),
                'Acceso guardado. Los móviles que estaban dentro tienen que entrar otra vez.'
              )
            }
          />
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-arcan-solido"
              checked={actual.activo}
              disabled={ocupado || !actual.usuario}
              onChange={(e) =>
                void ejecutar(() => llamar('movil.activar', { activo: e.target.checked }))
              }
            />
            Encender el acceso desde el móvil
          </label>
          {actual.error ? <p className="text-sm text-destructive">{actual.error}</p> : null}
          {actual.bloqueadaMinutos > 0 ? (
            <p className="text-sm text-destructive">
              La contraseña está bloqueada {actual.bloqueadaMinutos} min por intentos fallidos desde
              el móvil. Face ID sigue funcionando.
            </p>
          ) : null}
          <Tailscale
            estado={actual}
            ocupado={ocupado}
            onPublicar={() =>
              ejecutar(async () => {
                const { estado: nuevo, aviso } = await llamar('movil.publicar')
                if (aviso) {
                  toast.info(
                    'Activa HTTPS en la página de Tailscale que se ha abierto y vuelve a pulsar.'
                  )
                }
                return nuevo
              })
            }
            onComprobar={() => {
              setEstado(null)
              recargar()
            }}
          />
          <Llaves
            estado={actual}
            ocupado={ocupado}
            onQuitar={(id) =>
              ejecutar(() => llamar('movil.quitarLlave', { id }), 'Dispositivo quitado.')
            }
          />
        </>
      ) : null}
    </Vidrio>
  )
}

function Credenciales({
  estado,
  ocupado,
  onGuardar
}: {
  estado: MovilEstado
  ocupado: boolean
  onGuardar: (usuario: string, clave: string) => Promise<void>
}): React.JSX.Element {
  const [usuario, setUsuario] = useState(estado.usuario ?? 'admin')
  const [clave, setClave] = useState('')
  const [repetida, setRepetida] = useState('')
  const distintas = repetida.length > 0 && clave !== repetida
  const valida = usuario.trim().length >= 3 && clave.length >= 8 && clave === repetida

  return (
    <form
      className="flex flex-col gap-4 border-t border-arcan-borde pt-4"
      onSubmit={(e) => {
        e.preventDefault()
        void onGuardar(usuario.trim(), clave).then(() => {
          setClave('')
          setRepetida('')
        })
      }}
    >
      <p className="text-sm">
        {estado.usuario ? (
          <>
            Perfil admin: <span className="font-medium">{estado.usuario}</span>
          </>
        ) : (
          'Pon el usuario y la contraseña del perfil admin. Sirven para el móvil y para la futura versión web.'
        )}
      </p>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Campo etiqueta="Usuario" id="arcan-movil-usuario">
          <Entrada
            id="arcan-movil-usuario"
            value={usuario}
            maxLength={100}
            autoComplete="username"
            spellCheck={false}
            onChange={(e) => setUsuario(e.target.value)}
          />
        </Campo>
        <Campo etiqueta={estado.usuario ? 'Nueva contraseña' : 'Contraseña'} id="arcan-movil-clave">
          <Entrada
            id="arcan-movil-clave"
            type="password"
            value={clave}
            maxLength={500}
            autoComplete="new-password"
            onChange={(e) => setClave(e.target.value)}
          />
        </Campo>
        <Campo etiqueta="Repítela" id="arcan-movil-repetida">
          <Entrada
            id="arcan-movil-repetida"
            type="password"
            value={repetida}
            maxLength={500}
            autoComplete="new-password"
            onChange={(e) => setRepetida(e.target.value)}
          />
        </Campo>
      </div>
      <p className={distintas ? 'text-xs text-destructive' : 'text-xs text-arcan-texto-3'}>
        {distintas
          ? 'Las dos contraseñas no coinciden.'
          : 'Mínimo 8 caracteres. Arcan guarda solo un resumen cifrado (scrypt), nunca la contraseña, y solo en este ordenador.'}
      </p>
      <Boton
        variante="principal"
        type="submit"
        className="self-start"
        disabled={ocupado || !valida}
      >
        {estado.usuario ? 'Cambiar acceso' : 'Guardar acceso'}
      </Boton>
    </form>
  )
}

function Tailscale({
  estado,
  ocupado,
  onPublicar,
  onComprobar
}: {
  estado: MovilEstado
  ocupado: boolean
  onPublicar: () => Promise<void>
  onComprobar: () => void
}): React.JSX.Element {
  const { tailscale } = estado
  const listo = tailscale.publicado && estado.escuchando ? tailscale.direccion : null
  const qr = useQr(listo)
  return (
    <div className="flex flex-col gap-3 border-t border-arcan-borde pt-4">
      <p className="text-sm font-medium">Tailscale</p>
      {tailscale.estado === 'sin-instalar' ? (
        <p className="text-sm text-arcan-texto-2">
          Instala Tailscale en este ordenador y en el móvil, con la misma cuenta.
        </p>
      ) : tailscale.estado === 'sin-sesion' ? (
        <p className="text-sm text-arcan-texto-2">
          Abre Tailscale en este ordenador e inicia sesión.
        </p>
      ) : (
        <p className="font-mono text-xs break-all text-arcan-texto-3">{tailscale.direccion}</p>
      )}
      {tailscale.estado === 'conectado' && !tailscale.publicado ? (
        <Boton className="self-start" disabled={ocupado} onClick={() => void onPublicar()}>
          Publicar en mi red de Tailscale
        </Boton>
      ) : null}
      {listo ? (
        <div className="flex flex-wrap items-center gap-5">
          {qr ? (
            <img src={qr} alt="" width={140} height={140} className="rounded-lg bg-white p-1" />
          ) : null}
          <p className="max-w-sm text-sm text-arcan-texto-2">
            En el iPhone, con Tailscale activado, abre esta dirección en Safari (o escanea el
            código) y pulsa Compartir → «Añadir a pantalla de inicio».
          </p>
        </div>
      ) : null}
      <Boton variante="fantasma" className="self-start" disabled={ocupado} onClick={onComprobar}>
        Comprobar otra vez
      </Boton>
    </div>
  )
}

function Llaves({
  estado,
  ocupado,
  onQuitar
}: {
  estado: MovilEstado
  ocupado: boolean
  onQuitar: (id: string) => Promise<void>
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-3 border-t border-arcan-borde pt-4">
      <p className="text-sm font-medium">Face ID</p>
      {estado.llaves.length === 0 ? (
        <p className="text-sm text-arcan-texto-2">
          Ningún dispositivo todavía. Se activa desde el móvil, al entrar la primera vez.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {estado.llaves.map((llave) => (
            <li key={llave.id} className="flex items-center justify-between gap-3 text-sm">
              <span>
                {llave.nombre}
                <span className="text-arcan-texto-3">
                  {' '}
                  · desde el {fechaCorta(llave.creada)}
                  {llave.usada ? ` · usado el ${fechaCorta(llave.usada)}` : ' · sin usar'}
                </span>
              </span>
              <Boton variante="peligro" disabled={ocupado} onClick={() => void onQuitar(llave.id)}>
                Quitar
              </Boton>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
