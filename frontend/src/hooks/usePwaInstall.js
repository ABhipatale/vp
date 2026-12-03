import { useCallback, useEffect, useState } from 'react'

const DISMISS_KEY = 'w360-install-dismissed'
const DISMISS_DAYS = 14

const isStandalone = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true
const isIos = () => /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream
const isIosSafari = () => isIos() && /Safari/.test(navigator.userAgent) && !/CriOS|FxiOS|EdgiOS/.test(navigator.userAgent)

let deferredPrompt = null // captured once, shared by every component using the hook

/**
 * PWA install state.
 *  - canPrompt : browser offers a one-tap install (Android Chrome, desktop Chrome/Edge)
 *  - iosHint   : iPhone/iPad Safari — no prompt API, show "Share → Add to Home Screen" steps
 *  - installed : already running as an installed app
 */
export function usePwaInstall() {
  const [, force] = useState(0)
  const [installed, setInstalled] = useState(() => (typeof window !== 'undefined' ? isStandalone() : false))

  useEffect(() => {
    const onPrompt = (e) => { e.preventDefault(); deferredPrompt = e; force((n) => n + 1) }
    const onInstalled = () => { deferredPrompt = null; setInstalled(true) }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => { window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstalled) }
  }, [])

  const install = useCallback(async () => {
    if (!deferredPrompt) return false
    deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    deferredPrompt = null
    force((n) => n + 1)
    return outcome === 'accepted'
  }, [])

  const dismissedRecently = () => {
    try { return Date.now() - Number(localStorage.getItem(DISMISS_KEY) || 0) < DISMISS_DAYS * 864e5 } catch { return false }
  }
  const dismiss = useCallback(() => { try { localStorage.setItem(DISMISS_KEY, String(Date.now())) } catch { /* ignore */ } force((n) => n + 1) }, [])

  return {
    installed,
    canPrompt: !installed && !!deferredPrompt,
    iosHint: !installed && isIosSafari(),
    dismissedRecently: dismissedRecently(),
    install,
    dismiss,
  }
}
