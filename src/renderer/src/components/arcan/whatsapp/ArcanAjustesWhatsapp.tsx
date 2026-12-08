import { useEffect, useState } from 'react'
import QRCodeBrowser from 'qrcode/lib/browser'
import { toast } from 'sonner'
import type { ArcanMetodo } from '../../../../../shared/arcan/arcan-ipc'
import type { WhatsappAjustes } from '../../../../../shared/arcan/arcan-whatsapp-tipos'
import { llamar, mensajeDeError, telefonoDeJid } from '../arcan-cliente'
import { Boton, Campo, Entrada, Pastilla, TextoVacio, Vidrio } from '../arcan-ui'
import { ArcanSincronizarWhatsapp } from './ArcanSincronizar'
import {
  fechaCorta,
  haceTiempo,
  horasSinCaptura,
  NOMBRE_CONEXION,
  useEstadoWhatsapp,
  type EstadoWhatsappLeido
} from './arcan-whatsapp-cliente'

function useQr(texto: string | null): string | null {
  const [qr, setQr] = useState<{ texto: string; url: string } | null>(null)
  useEffect(() => {
    if (!texto) {
      return
    }
    let vigente = true
    QRCodeBrowser.toDataURL(texto, { errorCorrectionLevel: 'L', margin: 4, width: 288 }).then(
      (url) => vigente && setQr({ texto, url }),
      () => undefined
    )
    return () => {
      vigente = false
    }
  }, [texto])
  return qr && qr.texto === texto ? qr.url : null
}

type Accion = Extract<ArcanMetodo, 'whatsapp.conectar' | 'whatsapp.desconectar'>

export function ArcanAjustesWhatsapp(): React.JSX.Element {
  const { estado, error } = useEstadoWhatsapp()
  const [ocupado, setOcupado] = useState(false)
  const [confirmar, setConfirmar] = useState(false)

  const ejecutar = async (accion: () => Promise<unknown>): Promise<void> => {
    setOcupado(true)
    try {
      await accion()
    } catch (e) {
      toast.error(mensajeDeError(e))
    }
    setOcupado(false)
  }
  const conectarODesconectar = (metodo: Accion): void => {
    setConfirmar(false)
    void ejecutar(() => llamar(metodo))
  }

  const conexion = estado?.conexion ?? 'apagado'
  // Seeing the code here keeps it renewing for a while and replaces an expired one.
  useEffect(() => {
    if (conexion === 'qr') {
      void llamar('whatsapp.renovarQr').catch(() => undefined)
    }
  }, [conexion])
  return (
    <Vidrio
      titulo="WhatsApp"
      acciones={<Pastilla activa={conexion === 'conectado'}>{NOMBRE_CONEXION[conexion]}</Pastilla>}
    >
      {error ? <TextoVacio>No he podido leer el estado de WhatsApp: {error}</TextoVacio> : null}
      <p className="text-sm text-arcan-texto-2">
        Solo lectura: Arcan guarda en este ordenador los chats de los contactos que enlazas en sus
        empresas y los que contienen las palabras del repaso diario. Nunca envía mensajes, no marca
        nada como leído y no guarda contraseñas.
      </p>
      {estado ? <Aviso estado={estado} /> : null}
      {estado && conexion === 'apagado' ? (
        <Boton
          variante="principal"
          className="self-start"
          disabled={ocupado}
          onClick={() => conectarODesconectar('whatsapp.conectar')}
        >
          Conectar WhatsApp
        </Boton>
      ) : null}
      {estado && conexion !== 'apagado' ? (
        <>
          <Conexion
            estado={estado}
            onRenovar={() => void ejecutar(() => llamar('whatsapp.renovarQr'))}
          />
          <div className="flex flex-wrap items-center gap-2">
            <ArcanSincronizarWhatsapp />
            <Boton
              variante="secundario"
              disabled={ocupado}
              onClick={() =>
                void ejecutar(() => llamar('whatsapp.ventana', { visible: !estado.ventanaVisible }))
              }
            >
              {estado.ventanaVisible
                ? 'Ocultar la ventana de WhatsApp'
                : 'Ver la ventana de WhatsApp'}
            </Boton>
            {confirmar ? (
              <>
                <span className="text-sm text-arcan-texto-2">
                  Se cierra la sesión en este ordenador. Los mensajes guardados se quedan.
                </span>
                <Boton
                  variante="peligro"
                  disabled={ocupado}
                  onClick={() => conectarODesconectar('whatsapp.desconectar')}
                >
                  Sí, desconectar
                </Boton>
                <Boton variante="fantasma" onClick={() => setConfirmar(false)}>
                  No
                </Boton>
              </>
            ) : (
              <Boton variante="fantasma" onClick={() => setConfirmar(true)}>
                Desconectar
              </Boton>
            )}
          </div>
          <Guardado
            ajustes={estado.ajustes}
            onCambiar={(ajustes) => void ejecutar(() => llamar('whatsapp.ajustes', ajustes))}
          />
          <Repaso
            estado={estado}
            onCambiar={(ajustes) => void ejecutar(() => llamar('whatsapp.ajustes', ajustes))}
            onRepasar={() => void ejecutar(() => llamar('whatsapp.repasar'))}
          />
          <Contactos estado={estado} />
        </>
      ) : null}
    </Vidrio>
  )
}

function Aviso({ estado }: { estado: EstadoWhatsappLeido }): React.JSX.Element | null {
  const horas = horasSinCaptura(estado)
  if (horas === null) {
    return null
  }
  return (
    <p role="alert" className="rounded-[10px] border border-arcan-acento/40 px-4 py-3 text-sm">
      Lleva {horas} horas sin guardar mensajes. Los temporales que llegaron en ese tiempo pueden
      haberse perdido.
    </p>
  )
}

function Conexion({
  estado,
  onRenovar
}: {
  estado: EstadoWhatsappLeido
  onRenovar: () => void
}): React.JSX.Element {
  const qr = useQr(estado.conexion === 'qr' ? estado.qr : null)
  if (estado.conexion === 'cargando') {
    return <TextoVacio>Abriendo WhatsApp Web…</TextoVacio>
  }
  if (estado.conexion === 'error') {
    return <TextoVacio>Algo falla al leer WhatsApp Web: {estado.error}</TextoVacio>
  }
  if (estado.conexion === 'qr') {
    return (
      <div className="flex flex-wrap items-center gap-5">
        {qr ? (
          <img
            src={qr}
            alt="Código QR para vincular WhatsApp"
            className="size-[288px] rounded-[10px] [image-rendering:pixelated]"
          />
        ) : (
          <div
            role="status"
            className="flex size-[288px] flex-col items-center justify-center gap-4 rounded-[10px] border border-arcan-borde p-6 text-center text-sm text-arcan-texto-2"
          >
            {estado.qrCaducado ? (
              <>
                <p>El código ha caducado.</p>
                <Boton variante="principal" onClick={onRenovar}>
                  Generar un código nuevo
                </Boton>
              </>
            ) : (
              <p>Preparando un código nuevo…</p>
            )}
          </div>
        )}
        <div className="flex max-w-sm flex-col gap-2 text-sm text-arcan-texto-2">
          <p className="text-foreground">Vincula este ordenador una sola vez:</p>
          <p>
            En el móvil, abre WhatsApp › Dispositivos vinculados › Vincular un dispositivo y escanea
            el código.
          </p>
          <p>WhatsApp lo cambia cada 20 segundos. Si caduca, Arcan pide otro solo.</p>
        </div>
      </div>
    )
  }
  return (
    <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
      <div className="flex flex-col gap-0.5">
        <dt className="text-xs text-arcan-texto-2">Último mensaje guardado</dt>
        <dd>{estado.ultimoMensajeTs ? fechaCorta(estado.ultimoMensajeTs) : 'Ninguno todavía'}</dd>
      </div>
      <div className="flex flex-col gap-0.5">
        <dt className="text-xs text-arcan-texto-2">Última lectura</dt>
        <dd>{estado.ultimaCapturaTs ? haceTiempo(estado.ultimaCapturaTs, estado.leidoEn) : '—'}</dd>
      </div>
    </dl>
  )
}

function Guardado({
  ajustes,
  onCambiar
}: {
  ajustes: WhatsappAjustes
  onCambiar: (ajustes: WhatsappAjustes) => void
}): React.JSX.Element {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-xs text-arcan-texto-2">Qué se guarda</legend>
      <label className="flex items-center gap-2 text-sm text-arcan-texto-2">
        <input type="checkbox" checked disabled className="size-4 accent-arcan-solido" />
        Texto (siempre)
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={ajustes.medios}
          onChange={(e) => onCambiar({ ...ajustes, medios: e.target.checked })}
          className="size-4 accent-arcan-solido"
        />
        Fotos y archivos
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={ajustes.notasVoz}
          onChange={(e) => onCambiar({ ...ajustes, notasVoz: e.target.checked })}
          className="size-4 accent-arcan-solido"
        />
        Notas de voz
      </label>
    </fieldset>
  )
}

function Repaso({
  estado,
  onCambiar,
  onRepasar
}: {
  estado: EstadoWhatsappLeido
  onCambiar: (ajustes: WhatsappAjustes) => void
  onRepasar: () => void
}): React.JSX.Element {
  const { ajustes, repaso } = estado
  const [palabras, setPalabras] = useState(ajustes.guardarSiContiene)
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-1 text-xs text-arcan-texto-2">Repaso diario</legend>
      <p className="text-sm text-arcan-texto-2">
        Una vez al día, al encender el ordenador: guarda los chats nuevos que contengan estas
        palabras, trae lo que llegó con el ordenador apagado y Claude actualiza el resumen y la
        biblioteca de las empresas con mensajes nuevos. Los chats guardados así los eliges luego
        como dueño al crear o editar una empresa.
      </p>
      <Campo
        etiqueta="Guardar siempre los chats que contengan"
        id="arcan-whatsapp-palabras"
        ayuda="Separa varias palabras con comas. Da igual mayúsculas y tildes."
      >
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            onCambiar({ ...ajustes, guardarSiContiene: palabras })
          }}
        >
          <Entrada
            id="arcan-whatsapp-palabras"
            value={palabras}
            maxLength={300}
            onChange={(e) => setPalabras(e.target.value)}
          />
          <Boton
            variante="secundario"
            type="submit"
            disabled={palabras.trim() === ajustes.guardarSiContiene}
          >
            Guardar
          </Boton>
        </form>
      </Campo>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={ajustes.abrirAlEncender}
          disabled={!estado.arranqueDisponible}
          onChange={(e) => onCambiar({ ...ajustes, abrirAlEncender: e.target.checked })}
          className="size-4 accent-arcan-solido"
        />
        Abrir Arcan minimizado al encender el ordenador
      </label>
      {estado.arranqueDisponible ? null : (
        <p className="text-xs text-arcan-texto-3">
          Esto funciona con Arcan instalado. Ahora lo estás abriendo desde el código.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span>
          Último repaso:{' '}
          {repaso.ultimoTs ? haceTiempo(repaso.ultimoTs, estado.leidoEn) : 'ninguno todavía'}
        </span>
        <Boton
          variante="secundario"
          disabled={repaso.enCurso || estado.conexion !== 'conectado'}
          onClick={onRepasar}
        >
          {repaso.enCurso ? 'Repasando…' : 'Hacer el repaso ahora'}
        </Boton>
      </div>
      {repaso.resultado ? <p className="text-xs text-arcan-texto-2">{repaso.resultado}</p> : null}
    </fieldset>
  )
}

function Contactos({ estado }: { estado: EstadoWhatsappLeido }): React.JSX.Element {
  if (estado.contactos.length === 0) {
    return (
      <TextoVacio>
        Aún no se guarda ningún chat: enlaza el WhatsApp del dueño al editar una empresa, o espera
        al repaso diario.
      </TextoVacio>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs text-arcan-texto-2">
        Chats que se guardan ({estado.contactos.length})
      </span>
      <ul className="flex flex-col divide-y divide-arcan-borde">
        {estado.contactos.map((c) => (
          <li key={c.duenoId} className="flex items-center justify-between gap-3 py-2 text-sm">
            <span>
              {c.nombre} <span className="text-arcan-texto-3">{telefonoDeJid(c.jid)}</span>
            </span>
            {estado.conexion === 'conectado' ? (
              <span className={c.chatEncontrado ? 'text-arcan-acento' : 'text-arcan-texto-3'}>
                {c.chatEncontrado ? 'Chat encontrado' : 'Sin chat abierto todavía'}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}
