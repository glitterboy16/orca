// Opening at Windows start, so the daily WhatsApp review runs without Angel opening Arcan.
import { app, BrowserWindow } from 'electron'
import { BACKGROUND_OPEN_ARG } from '../../shared/app-lifecycle/launch/background-open-argv'
import { isHiddenHelperContents } from '../browser/hidden-helper-window'

const ARG_INICIO = '--arcan-inicio'

/** `pnpm dev` would register electron.exe itself, which opens nothing at login. */
export function arranqueDisponible(): boolean {
  return app.isPackaged && process.platform === 'win32'
}

export function aplicarArranque(abrirAlEncender: boolean): void {
  if (!arranqueDisponible()) {
    return
  }
  try {
    // Orca's background-open flag keeps the window from taking the foreground at login.
    app.setLoginItemSettings({
      openAtLogin: abrirAlEncender,
      args: [BACKGROUND_OPEN_ARG, ARG_INICIO]
    })
  } catch (error) {
    console.warn('[arcan] Could not change opening at Windows start:', error)
  }
}

let minimizada = false

/** Launched by Windows at login: the app window starts minimised instead of on screen. */
export function minimizarSiArranque(): void {
  if (minimizada || !process.argv.includes(ARG_INICIO)) {
    return
  }
  minimizada = true
  const minimizar = (ventana: BrowserWindow): void => {
    if (ventana.isVisible()) {
      ventana.minimize()
    } else {
      ventana.once('show', () => ventana.minimize())
    }
  }
  // Arcan's handlers register once the main window exists, so it is usually here already.
  const principal = BrowserWindow.getAllWindows().find(
    (v) => !v.isDestroyed() && !isHiddenHelperContents(v.webContents)
  )
  if (principal) {
    minimizar(principal)
    return
  }
  const alCrear = (_evento: Electron.Event, ventana: BrowserWindow): void => {
    if (!isHiddenHelperContents(ventana.webContents)) {
      app.off('browser-window-created', alCrear)
      minimizar(ventana)
    }
  }
  app.on('browser-window-created', alCrear)
}
