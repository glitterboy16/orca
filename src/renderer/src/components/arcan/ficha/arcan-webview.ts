import { useEffect, useRef, useState, type RefObject } from 'react'
import { ORCA_BROWSER_GUEST_WEB_PREFERENCES_ATTRIBUTE } from '../../../../../shared/browser/guest-lifecycle/browser-guest-web-preferences'
import { moveFocusToRendererBeforeWebviewDetach } from '@/components/browser-pane/host-guest/webview-registry'

export type EstadoWebview = {
  url: string
  titulo: string
  cargando: boolean
  fallo: string | null
}

/**
 * Mounts a guest page in `contenedor` with the company's browser profile. Main only admits
 * webviews on a registered profile partition, so the page gets Orca's hardened guest policies.
 */
export function useArcanWebview(
  contenedor: RefObject<HTMLDivElement | null>,
  url: string | null,
  particion: string | null,
  etiqueta: string
): { webview: RefObject<Electron.WebviewTag | null>; estado: EstadoWebview } {
  const webview = useRef<Electron.WebviewTag | null>(null)
  const [estado, setEstado] = useState<EstadoWebview>({
    url: url ?? '',
    titulo: '',
    cargando: true,
    fallo: null
  })

  useEffect(() => {
    const host = contenedor.current
    if (!host || !url || !particion) {
      return
    }
    // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the main window enables webviewTag, so Electron upgrades this element to a WebviewTag.
    const vista = document.createElement('webview') as Electron.WebviewTag
    vista.setAttribute('partition', particion)
    vista.setAttribute('webpreferences', ORCA_BROWSER_GUEST_WEB_PREFERENCES_ATTRIBUTE)
    vista.setAttribute('aria-label', etiqueta)
    vista.style.display = 'flex'
    vista.style.width = '100%'
    vista.style.height = '100%'
    vista.style.border = 'none'

    const alNavegar = (e: Electron.DidNavigateEvent): void =>
      setEstado((s) => ({ ...s, url: e.url, fallo: null }))
    const alNavegarDentro = (e: Electron.DidNavigateInPageEvent): void => {
      if (e.isMainFrame) {
        setEstado((s) => ({ ...s, url: e.url }))
      }
    }
    const alTitulo = (e: Electron.PageTitleUpdatedEvent): void =>
      setEstado((s) => ({ ...s, titulo: e.title }))
    const alEmpezar = (): void => setEstado((s) => ({ ...s, cargando: true }))
    const alParar = (): void => setEstado((s) => ({ ...s, cargando: false }))
    const alFallar = (e: Electron.DidFailLoadEvent): void => {
      // -3 is an aborted load, which a redirect or a new navigation causes on purpose.
      if (e.isMainFrame && e.errorCode !== -3) {
        setEstado((s) => ({ ...s, cargando: false, fallo: e.errorDescription || 'No carga' }))
      }
    }
    vista.addEventListener('did-navigate', alNavegar)
    vista.addEventListener('did-navigate-in-page', alNavegarDentro)
    vista.addEventListener('page-title-updated', alTitulo)
    vista.addEventListener('did-start-loading', alEmpezar)
    vista.addEventListener('did-stop-loading', alParar)
    vista.addEventListener('did-fail-load', alFallar)
    host.appendChild(vista)
    vista.setAttribute('src', url)
    webview.current = vista

    return () => {
      vista.removeEventListener('did-navigate', alNavegar)
      vista.removeEventListener('did-navigate-in-page', alNavegarDentro)
      vista.removeEventListener('page-title-updated', alTitulo)
      vista.removeEventListener('did-start-loading', alEmpezar)
      vista.removeEventListener('did-stop-loading', alParar)
      vista.removeEventListener('did-fail-load', alFallar)
      moveFocusToRendererBeforeWebviewDetach(vista)
      vista.remove()
      webview.current = null
    }
  }, [contenedor, url, particion, etiqueta])

  return { webview, estado }
}
