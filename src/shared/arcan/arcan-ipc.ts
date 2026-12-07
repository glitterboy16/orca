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
}

export type ArcanMetodo = keyof ArcanMetodos

export type ArcanRespuesta<M extends ArcanMetodo> =
  | { ok: true; valor: ArcanMetodos[M]['result'] }
  | { ok: false; error: string }

export type ArcanEvento = { tipo: 'datos-cambiados' }
