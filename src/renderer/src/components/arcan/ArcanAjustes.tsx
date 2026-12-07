import { useState } from 'react'
import { toast } from 'sonner'
import type { ArcanEstado } from '../../../../shared/arcan/arcan-tipos'
import { llamar, mensajeDeError, useDatosArcan } from './arcan-cliente'
import { useArcanNavegacion, type ArcanPantalla } from './arcan-navegacion'
import { Boton, Campo, Entrada, Pastilla, TextoVacio, Vidrio, Volver } from './arcan-ui'

export function ArcanAjustes({ volverA }: { volverA: ArcanPantalla }): React.JSX.Element {
  const ir = useArcanNavegacion((s) => s.ir)
  const { datos: estado, error } = useDatosArcan('estado', () => llamar('estado.obtener'))

  return (
    <div className="min-h-0 flex-1 scrollbar-sleek overflow-y-auto">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-7 px-10 py-8">
        <Volver onClick={() => ir(volverA)}>Volver</Volver>
        <h1 className="arcan-titulo text-[32px] leading-tight">Ajustes</h1>

        <Vidrio titulo="WhatsApp" acciones={<Pastilla>Sin conectar</Pastilla>}>
          <TextoVacio>
            Arcan guardará aquí, solo para leer, los chats de los dueños que enlaces. Nunca envía
            mensajes ni toca tus ajustes de WhatsApp.
          </TextoVacio>
        </Vidrio>

        <Vidrio titulo="Datos">
          {error ? <TextoVacio>No he podido leer el estado: {error}</TextoVacio> : null}
          {estado ? <ArcanDatos estado={estado} /> : null}
        </Vidrio>
      </div>
    </div>
  )
}

function ArcanDatos({ estado }: { estado: ArcanEstado }): React.JSX.Element {
  const [url, setUrl] = useState('')
  const [token, setToken] = useState('')
  const [copiar, setCopiar] = useState(true)
  const [ocupado, setOcupado] = useState(false)
  const { almacen } = estado

  const conectar = async (): Promise<void> => {
    setOcupado(true)
    try {
      await llamar('ajustes.conectarTurso', { url, token, copiarLocales: copiar })
      setToken('')
      toast.success('Turso conectado. Tus datos ya se guardan allí.')
    } catch (e) {
      toast.error(mensajeDeError(e))
    }
    setOcupado(false)
  }

  const desconectar = async (): Promise<void> => {
    setOcupado(true)
    try {
      await llamar('ajustes.desconectarTurso')
      toast.success('Turso desconectado. Arcan vuelve a usar los datos de este ordenador.')
    } catch (e) {
      toast.error(mensajeDeError(e))
    }
    setOcupado(false)
  }

  if (almacen.tipo === 'turso') {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm">
          Dónde se guardan: <span className="font-medium">Turso</span>
          <span className="block font-mono text-xs break-all text-arcan-texto-3">
            {almacen.url}
          </span>
        </p>
        {almacen.error ? (
          <p className="text-sm text-destructive">No conecta ahora mismo: {almacen.error}</p>
        ) : null}
        <p className="text-xs text-arcan-texto-3">
          El token está cifrado con el llavero del sistema. Si desconectas, Arcan vuelve a los datos
          que había en este ordenador; lo que está en Turso se queda allí.
        </p>
        <Boton className="self-start" disabled={ocupado} onClick={() => void desconectar()}>
          Desconectar Turso
        </Boton>
      </div>
    )
  }

  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void conectar()
      }}
    >
      <p className="text-sm">
        Dónde se guardan: <span className="font-medium">este ordenador</span>
        <span className="block font-mono text-xs break-all text-arcan-texto-3">{almacen.ruta}</span>
      </p>
      <p className="text-sm text-arcan-texto-2">
        Conecta una base de Turso para tener las bóvedas, empresas y tareas en la nube.
      </p>
      <Campo etiqueta="URL de la base" id="arcan-turso-url">
        <Entrada
          id="arcan-turso-url"
          value={url}
          maxLength={500}
          autoComplete="off"
          spellCheck={false}
          placeholder="libsql://arcan-tu-usuario.turso.io"
          onChange={(e) => setUrl(e.target.value)}
        />
      </Campo>
      <Campo
        etiqueta="Token"
        id="arcan-turso-token"
        ayuda="Se guarda cifrado con el llavero del sistema, nunca en texto plano."
      >
        <Entrada
          id="arcan-turso-token"
          type="password"
          value={token}
          maxLength={4000}
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setToken(e.target.value)}
        />
      </Campo>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={copiar}
          onChange={(e) => setCopiar(e.target.checked)}
          className="size-4 accent-arcan-solido"
        />
        Copiar a Turso lo que ya hay en este ordenador
      </label>
      <Boton
        variante="principal"
        type="submit"
        className="self-start"
        disabled={ocupado || !url.trim() || !token.trim()}
      >
        {ocupado ? 'Conectando…' : 'Conectar Turso'}
      </Boton>
    </form>
  )
}
