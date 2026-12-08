import { app, ipcMain } from 'electron'
import { ARCAN_INVOKE_CHANNEL } from '../../shared/arcan/arcan-ipc'
import { registerLazyIpcHandleGroup } from '../ipc/lazy-ipc-handle-group'
import { minimizarSiArranque } from './arcan-arranque'

// Long enough for the app window to settle before WhatsApp Web starts loading in the background.
const RETRASO_WHATSAPP = 10_000

export function registerLazyArcanHandlers(): void {
  ipcMain.removeHandler(ARCAN_INVOKE_CHANNEL)
  registerLazyIpcHandleGroup([ARCAN_INVOKE_CHANNEL], async (ipc) => {
    const { registerArcanHandlers } = await import('./arcan-ipc')
    registerArcanHandlers(ipc)
  })
  minimizarSiArranque()
  programarWhatsapp()
}

// Capture has to run even if Angel never opens Clientes, or temporary messages are lost; the phone app
// has to answer without him opening it either.
function programarWhatsapp(): void {
  void app.whenReady().then(() => {
    setTimeout(() => {
      Promise.all([import('./whatsapp/arcan-whatsapp'), import('./whatsapp/arcan-whatsapp-repaso')])
        .then(async ([{ arcanWhatsapp }, { vigilarRepaso }]) => {
          vigilarRepaso()
          await arcanWhatsapp.arrancarSiActivo()
        })
        .catch((error: unknown) => console.warn('[arcan] WhatsApp did not start:', error))
      import('./movil/arcan-movil-ipc')
        .then(({ arrancarMovilSiActivo }) => arrancarMovilSiActivo())
        .catch((error: unknown) => console.warn('[arcan] phone app did not start:', error))
    }, RETRASO_WHATSAPP)
  })
}
