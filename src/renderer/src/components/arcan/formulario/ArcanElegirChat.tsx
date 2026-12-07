import { useEffect, useState } from 'react'
import { MessageCircle, Users } from 'lucide-react'
import type { WhatsappChat } from '../../../../../shared/arcan/arcan-whatsapp-tipos'
import { llamar, mensajeDeError, telefonoDeJid } from '../arcan-cliente'
import { Boton, Entrada, TextoVacio } from '../arcan-ui'
import { fechaCorta, useEstadoWhatsapp } from '../whatsapp/arcan-whatsapp-cliente'

type Carga = { chats: WhatsappChat[] | null; error: string | null }

function useChats(activo: boolean): Carga {
  const [carga, setCarga] = useState<Carga>({ chats: null, error: null })
  useEffect(() => {
    if (!activo) {
      return
    }
    let vigente = true
    llamar('whatsapp.chats').then(
      (chats) => vigente && setCarga({ chats, error: null }),
      (e: unknown) => vigente && setCarga({ chats: null, error: mensajeDeError(e) })
    )
    return () => {
      vigente = false
    }
  }, [activo])
  return carga
}

const sinAcentos = (texto: string): string =>
  texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

/** Links a contact to one of Angel's WhatsApp chats; by number when WhatsApp is not connected. */
export function ArcanElegirChat({
  id,
  jid,
  nombreChat,
  telefono,
  onElegir,
  onTelefono
}: {
  id: string
  jid: string | null
  nombreChat: string | null
  telefono: string
  onElegir: (chat: WhatsappChat | null) => void
  onTelefono: (telefono: string) => void
}): React.JSX.Element {
  const { estado } = useEstadoWhatsapp()
  const conectado = estado?.conexion === 'conectado'
  const [abierto, setAbierto] = useState(false)
  const [aMano, setAMano] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const { chats, error } = useChats(abierto && conectado)

  const filtro = sinAcentos(busqueda.trim())
  const visibles = (chats ?? [])
    .filter(
      (c) =>
        !filtro ||
        sinAcentos(c.nombre).includes(filtro) ||
        c.jid.includes(filtro.replace(/\D/g, '') || '-')
    )
    .slice(0, 200)

  if (aMano || (!conectado && !jid)) {
    return (
      <div className="flex flex-col gap-1.5">
        <Entrada
          id={id}
          type="tel"
          value={telefono}
          maxLength={40}
          placeholder="Número con prefijo del país"
          onChange={(e) => onTelefono(e.target.value)}
        />
        <p className="text-xs text-arcan-texto-3">
          {conectado ? (
            <button
              type="button"
              className="text-arcan-acento underline-offset-4 hover:underline"
              onClick={() => setAMano(false)}
            >
              Elegir de mis chats
            </button>
          ) : (
            'Conecta WhatsApp en Ajustes para elegir de tus chats, grupos incluidos.'
          )}
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-11 items-center justify-between gap-3 rounded-[10px] border border-arcan-borde-fuerte bg-background/55 px-3">
        <span className="min-w-0 truncate text-sm">
          {jid ? (
            <>
              {nombreChat ?? telefonoDeJid(jid)}
              {nombreChat ? (
                <span className="text-arcan-texto-3"> · {telefonoDeJid(jid)}</span>
              ) : null}
            </>
          ) : (
            <span className="text-arcan-texto-3">Sin chat</span>
          )}
        </span>
        <span className="flex shrink-0 gap-1">
          {jid ? (
            <Boton variante="fantasma" className="min-h-8 px-2" onClick={() => onElegir(null)}>
              Quitar
            </Boton>
          ) : null}
          {conectado ? (
            <Boton
              id={id}
              variante="fantasma"
              className="min-h-8 px-2"
              aria-expanded={abierto}
              onClick={() => setAbierto(!abierto)}
            >
              {jid ? 'Cambiar' : 'Elegir chat'}
            </Boton>
          ) : (
            <Boton
              id={id}
              variante="fantasma"
              className="min-h-8 px-2"
              onClick={() => setAMano(true)}
            >
              Cambiar número
            </Boton>
          )}
        </span>
      </div>
      {abierto ? (
        <div className="flex flex-col gap-2 rounded-[10px] border border-arcan-borde p-2">
          <Entrada
            aria-label="Buscar en tus chats"
            autoFocus
            value={busqueda}
            placeholder="Buscar por nombre o número"
            onChange={(e) => setBusqueda(e.target.value)}
          />
          {error ? <TextoVacio>{error}</TextoVacio> : null}
          {!chats && !error ? <TextoVacio>Leyendo tus chats…</TextoVacio> : null}
          {chats && visibles.length === 0 ? <TextoVacio>Ningún chat coincide.</TextoVacio> : null}
          <ul className="scrollbar-sleek flex max-h-72 flex-col overflow-y-auto">
            {visibles.map((c) => {
              const Icono = c.grupo ? Users : MessageCircle
              return (
                <li key={c.jid}>
                  <button
                    type="button"
                    onClick={() => {
                      onElegir(c)
                      setAbierto(false)
                      setBusqueda('')
                    }}
                    className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left text-sm hover:bg-arcan-vidrio focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <Icono className="size-4 shrink-0 text-arcan-texto-3" aria-hidden />
                    <span className="min-w-0 flex-1 truncate">{c.nombre}</span>
                    <span className="shrink-0 text-xs text-arcan-texto-3">
                      {telefonoDeJid(c.jid)}
                      {c.ultimoTs ? ` · ${fechaCorta(c.ultimoTs)}` : ''}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
          <button
            type="button"
            className="self-start text-xs text-arcan-acento underline-offset-4 hover:underline"
            onClick={() => {
              setAMano(true)
              setAbierto(false)
            }}
          >
            Escribir el número a mano
          </button>
        </div>
      ) : null}
    </div>
  )
}
