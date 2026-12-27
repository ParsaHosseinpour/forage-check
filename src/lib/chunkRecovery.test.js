import { describe, expect, it, vi } from 'vitest'
import { attemptChunkReload, installChunkRecovery, isChunkLoadError } from './chunkRecovery'

function makeWindow({ stored = null, online = true, hasSw = false } = {}) {
  const store = new Map()
  if (stored !== null) store.set('forage-check:chunk-reload-at', String(stored))
  const reload = vi.fn()
  const listeners = new Map()
  const win = {
    location: { reload },
    sessionStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    },
    addEventListener: (type, fn) => listeners.set(type, fn),
    removeEventListener: (type) => listeners.delete(type),
  }
  const nav = hasSw
    ? {
        onLine: online,
        serviceWorker: {
          getRegistration: vi.fn().mockResolvedValue({
            waiting: { postMessage: vi.fn() },
            update: vi.fn().mockResolvedValue(undefined),
          }),
        },
      }
    : { onLine: online }

  return { win, nav, reload, store, listeners }
}

describe('chunkRecovery', () => {
  it('detects dynamic import and chunk preload errors', () => {
    expect(isChunkLoadError(new Error('Failed to fetch dynamically imported module: /assets/BarcodeScanner-123.js'))).toBe(true)
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true)
    expect(isChunkLoadError(new Error('Unable to preload CSS for /assets/app.css'))).toBe(true)
    expect(isChunkLoadError(new Error('Cannot read properties of null'))).toBe(false)
  })

  it('reloads once and enforces the cooldown window', () => {
    const { win, nav, reload } = makeWindow({ online: true })
    expect(attemptChunkReload({ win, nav, now: () => 10_000 })).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)

    // Within 30s cooldown: must not loop.
    expect(attemptChunkReload({ win, nav, now: () => 25_000 })).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)

    // After 30s cooldown: allowed again.
    expect(attemptChunkReload({ win, nav, now: () => 41_000 })).toBe(true)
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('does not reload while offline', () => {
    const { win, nav, reload } = makeWindow({ online: false })
    expect(attemptChunkReload({ win, nav, now: () => 10_000 })).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('skips waiting SW and reloads when service worker is registered', async () => {
    const { win, nav, reload } = makeWindow({ online: true, hasSw: true })
    expect(attemptChunkReload({ win, nav, now: () => 10_000 })).toBe(true)
    await new Promise((r) => setTimeout(r, 10))
    const reg = await nav.serviceWorker.getRegistration.mock.results[0].value
    expect(reg.waiting.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    expect(reg.update).toHaveBeenCalledTimes(1)
    expect(reload).toHaveBeenCalledTimes(1)
  })

  it('wires and cleans up vite:preloadError listener', () => {
    const { win, listeners } = makeWindow({ online: true })
    const detach = installChunkRecovery(win)
    expect(listeners.has('vite:preloadError')).toBe(true)
    detach()
    expect(listeners.has('vite:preloadError')).toBe(false)
  })
})
