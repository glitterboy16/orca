import type {
  ArcanEvento,
  ArcanMetodo,
  ArcanMetodos,
  ArcanRespuesta
} from '../../../shared/arcan/arcan-ipc'

/** Arcan's client panel; see main/arcan/arcan-ipc.ts. */
export type ArcanApi = {
  invocar: <M extends ArcanMetodo>(
    metodo: M,
    ...params: ArcanMetodos[M]['params'] extends void ? [] : [ArcanMetodos[M]['params']]
  ) => Promise<ArcanRespuesta<M>>
  alEvento: (callback: (evento: ArcanEvento) => void) => () => void
}
