import { ipcRenderer } from 'electron'
import {
  ARCAN_EVENT_CHANNEL,
  ARCAN_INVOKE_CHANNEL,
  type ArcanEvento
} from '../../../shared/arcan/arcan-ipc'
import type { PreloadApi } from '../../api-types'

export const arcanApi = {
  invocar: (metodo, ...params) => ipcRenderer.invoke(ARCAN_INVOKE_CHANNEL, metodo, params[0]),
  alEvento: (callback) => {
    const listener = (_event: Electron.IpcRendererEvent, evento: ArcanEvento): void =>
      callback(evento)
    ipcRenderer.on(ARCAN_EVENT_CHANNEL, listener)
    return () => ipcRenderer.removeListener(ARCAN_EVENT_CHANNEL, listener)
  }
} satisfies PreloadApi['arcan']
