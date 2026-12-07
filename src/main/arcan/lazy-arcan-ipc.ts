import { ipcMain } from 'electron'
import { ARCAN_INVOKE_CHANNEL } from '../../shared/arcan/arcan-ipc'
import { registerLazyIpcHandleGroup } from '../ipc/lazy-ipc-handle-group'

export function registerLazyArcanHandlers(): void {
  ipcMain.removeHandler(ARCAN_INVOKE_CHANNEL)
  registerLazyIpcHandleGroup([ARCAN_INVOKE_CHANNEL], async (ipc) => {
    const { registerArcanHandlers } = await import('./arcan-ipc')
    registerArcanHandlers(ipc)
  })
}
