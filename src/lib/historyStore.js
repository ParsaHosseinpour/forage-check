const HISTORY_KEY = 'forage-check:v1:history'
const MAX_ENTRIES = 50

function getStorage() {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null
  } catch {
    return null
  }
}

export function readHistory(storage = getStorage()) {
  if (!storage) return []
  try {
    const raw = storage.getItem(HISTORY_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter((entry) => entry && typeof entry.code === 'string' && entry.product)
  } catch {
    return []
  }
}

export function recordHistoryEntry(product, { storage = getStorage(), now = Date.now() } = {}) {
  const code = String(product?.code ?? '').trim()
  if (!code || !product) return readHistory(storage)

  const current = readHistory(storage).filter((entry) => entry.code !== code)
  const entry = {
    code,
    scannedAt: new Date(now).toISOString(),
    product,
  }
  const next = [entry, ...current].slice(0, MAX_ENTRIES)
  if (storage) {
    try {
      storage.setItem(HISTORY_KEY, JSON.stringify(next))
    } catch {
      // Storage quota full or blocked — keep app calm and functional.
    }
  }
  return next
}

export function removeHistoryEntry(code, storage = getStorage()) {
  const next = readHistory(storage).filter((entry) => entry.code !== code)
  if (storage) {
    try {
      storage.setItem(HISTORY_KEY, JSON.stringify(next))
    } catch {
      // ignore
    }
  }
  return next
}

export function clearHistory(storage = getStorage()) {
  if (storage) {
    try {
      storage.removeItem(HISTORY_KEY)
    } catch {
      // ignore
    }
  }
  return []
}

export function formatRelativeTime(iso, now = Date.now()) {
  const ms = Date.parse(iso || '')
  if (!Number.isFinite(ms)) return ''
  const diffSec = Math.max(0, Math.round((now - ms) / 1000))
  if (diffSec < 60) return 'Just now'
  const diffMin = Math.round(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.round(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDays = Math.round(diffHr / 24)
  if (diffDays === 1) return 'Yesterday'
  if (diffDays < 7) return `${diffDays}d ago`
  try {
    return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  } catch {
    return ''
  }
}
