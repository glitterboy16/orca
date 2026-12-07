import { app, ipcMain } from 'electron'
import { ARCAN_INVOKE_CHANNEL } from '../../shared/arcan/arcan-ipc'
import { registerLazyIpcHandleGroup } from '../ipc/lazy-ipc-handle-group'

// Long enough for the app window to settle before WhatsApp Web starts loading in the background.
const RETRASO_WHATSAPP = 10_000

export function registerLazyArcanHandlers(): void {
  ipcMain.removeHandler(ARCAN_INVOKE_CHANNEL)
  registerLazyIpcHandleGroup([ARCAN_INVOKE_CHANNEL], async (ipc) => {
    const { registerArcanHandlers } = await import('./arcan-ipc')
    registerArcanHandlers(ipc)
  })
  programarWhatsapp()
}

// Capture has to run even if Angel never opens Clientes, or temporary messages are lost.
function programarWhatsapp(): void {
  void app.whenReady().then(() => {
    setTimeout(() => {
      import('./whatsapp/arcan-whatsapp')
        .then(({ arcanWhatsapp }) => arcanWhatsapp.arrancarSiActivo())
        .catch((error: unknown) => console.warn('[arcan] WhatsApp did not start:', error))
    }, RETRASO_WHATSAPP)
  })
}
