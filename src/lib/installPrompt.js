let deferredPrompt = null
let initialized = false
const listeners = new Set()

function isStandaloneMode() {
  if (typeof window === 'undefined') return false
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
    window.navigator?.standalone,
  )
}

function getState() {
  if (isStandaloneMode()) return 'installed'
  if (deferredPrompt) return 'available'
  return 'none'
}

let currentState = 'none'

function notify() {
  currentState = getState()
  for (const listener of listeners) listener()
}

export function initInstallPrompt() {
  if (initialized || typeof window === 'undefined') return
  initialized = true
  currentState = getState()

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPrompt = e
    notify()
  })

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    currentState = 'installed'
    for (const listener of listeners) listener()
  })

  const mq = window.matchMedia?.('(display-mode: standalone)')
  mq?.addEventListener?.('change', notify)
}

export function subscribeInstall(listener) {
  initInstallPrompt()
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getInstallState() {
  initInstallPrompt()
  return currentState
}

export async function promptInstall() {
  if (!deferredPrompt) return false
  const ev = deferredPrompt
  deferredPrompt = null
  notify()
  try {
    ev.prompt()
    const choice = await ev.userChoice
    if (choice?.outcome === 'accepted') {
      currentState = 'installed'
      for (const listener of listeners) listener()
      return true
    }
    return false
  } catch {
    return false
  }
}

export function isIosBrowser() {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent || ''
  if (/iphone|ipad|ipod/i.test(ua)) return true
  // iPadOS Safari reports a Macintosh UA with multi-touch points.
  return navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
}
