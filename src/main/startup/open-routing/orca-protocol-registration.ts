import type { App } from 'electron'

/**
 * Registers `arcan://` with Windows, which NSIS installs leave unregistered; macOS reads it from
 * Info.plist and Linux packages from the desktop entry. Only packaged desktop launches register,
 * so dev, test and serve runs never take over the machine's handler.
 */
export function registerOrcaProtocolClient(
  app: Pick<App, 'isPackaged' | 'isDefaultProtocolClient' | 'setAsDefaultProtocolClient'>,
  options: { platform: NodeJS.Platform; desktopLaunch: boolean }
): boolean {
  if (options.platform !== 'win32' || !app.isPackaged || !options.desktopLaunch) {
    return false
  }
  // Arcan registers its own scheme so the real Orca installed beside it keeps orca:// links.
  if (app.isDefaultProtocolClient('arcan')) {
    return false
  }
  try {
    return app.setAsDefaultProtocolClient('arcan')
  } catch (error) {
    console.warn('[protocol] Failed to register arcan:// links:', error)
    return false
  }
}
