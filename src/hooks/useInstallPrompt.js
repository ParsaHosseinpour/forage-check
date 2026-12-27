import { useEffect, useState } from 'react'

/** Captures the browser PWA install prompt when supported. */
export function useInstallPrompt() {
  const [promptEvent, setPromptEvent] = useState(null)
  const [installed, setInstalled] = useState(() => {
    if (typeof window === 'undefined') return false
    return window.matchMedia?.('(display-mode: standalone)')?.matches || Boolean(window.navigator.standalone)
  })

  useEffect(() => {
    const onBeforeInstall = (e) => {
      e.preventDefault()
      setPromptEvent(e)
    }
    const onAppInstalled = () => {
      setPromptEvent(null)
      setInstalled(true)
    }
    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    window.addEventListener('appinstalled', onAppInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onAppInstalled)
    }
  }, [])

  const install = async () => {
    if (!promptEvent) return false
    promptEvent.prompt()
    const choice = await promptEvent.userChoice.catch(() => ({ outcome: 'dismissed' }))
    setPromptEvent(null)
    return choice?.outcome === 'accepted'
  }

  return { canInstall: Boolean(promptEvent) && !installed, installed, install }
}
