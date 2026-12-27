const RELOAD_KEY = 'forage-check:chunk-reload-at'
const COOLDOWN_MS = 30_000

const CHUNK_ERROR_RE = /failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|loading chunk [\w-]+ failed|unable to preload css/i

export function isChunkLoadError(error) {
  const message = String(error?.message || error || '')
  return CHUNK_ERROR_RE.test(message)
}

/**
 * Recover once from stale hashed JS/CSS chunk failures after a deployment
 * (for example when an open tab or installed PWA still holds an older
 * index.html or waiting service worker). Guarded by navigator.onLine and a
 * sessionStorage cooldown so it never causes a reload loop.
 */
export function attemptChunkReload({
  win = typeof window !== 'undefined' ? window : null,
  nav = typeof navigator !== 'undefined' ? navigator : null,
  now = () => Date.now(),
  cooldownMs = COOLDOWN_MS,
} = {}) {
  if (!win) return false
  if (nav && nav.onLine === false) return false

  try {
    const last = Number(win.sessionStorage?.getItem(RELOAD_KEY) || 0)
    const current = now()
    if (Number.isFinite(last) && last > 0 && current - last < cooldownMs) {
      return false
    }
    win.sessionStorage?.setItem(RELOAD_KEY, String(current))
  } catch {
    return false
  }

  try {
    if (nav?.serviceWorker?.getRegistration) {
      nav.serviceWorker.getRegistration().then((reg) => {
        if (reg?.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' })
        reg?.update?.().catch(() => {})
      }).catch(() => {}).finally(() => {
        win.location.reload()
      })
      return true
    }
  } catch {
    // Fall through to plain reload.
  }

  win.location.reload()
  return true
}

export function installChunkRecovery(win = typeof window !== 'undefined' ? window : null) {
  if (!win?.addEventListener) return () => {}

  const onPreloadError = (event) => {
    if (attemptChunkReload({ win })) {
      event.preventDefault?.()
    }
  }

  win.addEventListener('vite:preloadError', onPreloadError)
  return () => win.removeEventListener('vite:preloadError', onPreloadError)
}
