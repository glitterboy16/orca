import type {
  ArcanEstado,
  ArcanSesiones,
  Boveda,
  BovedaResumen,
  Dueno,
  Empresa,
  EmpresaEntrada,
  EmpresaFila,
  Tarea,
  TareaConEmpresa
} from './arcan-tipos'
import type {
  Mensaje,
  MensajesPagina,
  NuevosEmpresa,
  ResumenDueno,
  WhatsappAjustes,
  WhatsappChat,
  WhatsappEstado,
  WhatsappSincronizado
} from './arcan-whatsapp-tipos'
import type { ElementoBiblioteca, ElementoEntrada } from './arcan-biblioteca-tipos'
import type { MovilEstado, MovilPublicado } from './arcan-movil-tipos'

export const ARCAN_INVOKE_CHANNEL = 'arcan:invoke'
export const ARCAN_EVENT_CHANNEL = 'arcan:evento'

/** Every main-side call the Arcan page can make: params in, result out. */
export type ArcanMetodos = {
  'estado.obtener': { params: void; result: ArcanEstado }
  'estado.recordarBoveda': { params: { bovedaId: string | null }; result: void }
  'bovedas.listar': { params: void; result: BovedaResumen[] }
  'bovedas.crear': { params: { nombre: string }; result: Boveda }
  'bovedas.renombrar': { params: { id: string; nombre: string }; result: void }
  'empresas.listar': { params: { bovedaId: string }; result: EmpresaFila[] }
  'empresas.obtener': { params: { id: string }; result: Empresa | null }
  'empresas.guardar': { params: EmpresaEntrada; result: { id: string } }
  'empresas.borrar': { params: { id: string }; result: void }
  'duenos.listar': { params: void; result: Dueno[] }
  'tareas.crear': { params: { empresaId: string; texto: string }; result: Tarea }
  'tareas.marcar': { params: { id: string; hecha: boolean }; result: void }
  'tareas.borrar': { params: { id: string }; result: void }
  'tareas.pendientesBoveda': { params: { bovedaId: string }; result: TareaConEmpresa[] }
  'ajustes.conectarTurso': {
    params: { url: string; token: string; copiarLocales: boolean }
    result: ArcanEstado
  }
  'ajustes.desconectarTurso': { params: void; result: ArcanEstado }
  /** Creates the company's browser profile on first use. */
  'redes.perfil': { params: { empresaId: string }; result: { particion: string } }
  'redes.sesiones': { params: { empresaId: string }; result: ArcanSesiones }
  'whatsapp.estado': { params: void; result: WhatsappEstado }
  /** Starts the WhatsApp Web window; it stays on, hidden, while Arcan runs. */
  'whatsapp.conectar': { params: void; result: WhatsappEstado }
  'whatsapp.desconectar': { params: void; result: WhatsappEstado }
  'whatsapp.ventana': { params: { visible: boolean }; result: WhatsappEstado }
  'whatsapp.ajustes': { params: WhatsappAjustes; result: WhatsappEstado }
  'whatsapp.renovarQr': { params: void; result: WhatsappEstado }
  'whatsapp.repasar': { params: void; result: WhatsappEstado }
  /** The contact's latest `limite` messages, oldest first. */
  'whatsapp.mensajes': { params: { duenoId: string; limite: number }; result: MensajesPagina }
  'whatsapp.archivos': { params: { duenoIds: string[] }; result: Mensaje[] }
  /** Image bytes as a data URL, for photos saved from WhatsApp. */
  'whatsapp.imagen': { params: { id: string }; result: string | null }
  'whatsapp.abrirArchivo': { params: { id: string; enCarpeta: boolean }; result: void }
  'whatsapp.marcarVisto': { params: { duenoIds: string[] }; result: void }
  'whatsapp.nuevosBoveda': { params: { bovedaId: string }; result: NuevosEmpresa[] }
  'whatsapp.chats': { params: void; result: WhatsappChat[] }
  /** Brings older history for these contacts' chats, or for every linked chat when null. */
  'whatsapp.sincronizar': { params: { duenoIds: string[] | null }; result: WhatsappSincronizado }
  'resumenes.obtener': { params: { duenoIds: string[] }; result: ResumenDueno[] }
  'biblioteca.listar': { params: { empresaId: string }; result: ElementoBiblioteca[] }
  'biblioteca.guardar': { params: ElementoEntrada; result: { id: string } }
  'biblioteca.borrar': { params: { id: string; empresaId: string }; result: void }
  /** The credential's password, decrypted on demand. */
  'biblioteca.revelar': { params: { id: string; empresaId: string }; result: string }
  'biblioteca.copiar': { params: { id: string; empresaId: string }; result: void }
  /** Opens a file picker; returns how many files were added. */
  'biblioteca.anadirArchivos': { params: { empresaId: string }; result: number }
  'biblioteca.abrir': {
    params: { id: string; empresaId: string; enCarpeta: boolean }
    result: void
  }
  'biblioteca.imagen': { params: { id: string; empresaId: string }; result: string | null }
  /** Runs `claude -p` over the contact's messages since the last summary. */
  'resumenes.actualizar': { params: { duenoId: string }; result: ResumenDueno }
  'movil.estado': { params: void; result: MovilEstado }
  'movil.activar': { params: { activo: boolean }; result: MovilEstado }
  /** Only a scrypt hash of the password is kept; new credentials sign every phone out. */
  'movil.credenciales': { params: { usuario: string; clave: string }; result: MovilEstado }
  'movil.quitarLlave': { params: { id: string }; result: MovilEstado }
  /** Points Tailscale Serve (HTTPS, private network only) at the phone app. */
  'movil.publicar': { params: void; result: MovilPublicado }
}

export type ArcanMetodo = keyof ArcanMetodos

export type ArcanRespuesta<M extends ArcanMetodo> =
  | { ok: true; valor: ArcanMetodos[M]['result'] }
  | { ok: false; error: string }

export type ArcanEvento = { tipo: 'datos-cambiados' }
