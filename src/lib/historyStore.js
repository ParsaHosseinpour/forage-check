import { sanitizeImageUrl } from './verdict.js'

const HISTORY_KEY_PREFIX = 'forage-check:v1:history'
const MAX_ENTRIES = 50

function getStorage() {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null
  } catch {
    return null
  }
}

export function getHistoryStorageKey(userId) {
  const cleanId = String(userId ?? '').trim()
  return cleanId ? `${HISTORY_KEY_PREFIX}:${cleanId}` : null
}

function isQuotaError(err) {
  return (
    err?.name === 'QuotaExceededError' ||
    err?.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    err?.code === 22 ||
    err?.code === 1014
  )
}

export function readHistory(userId, storage = getStorage()) {
  const key = getHistoryStorageKey(userId)
  if (!storage || !key) return []
  try {
    const raw = storage.getItem(key)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed
      .filter((entry) => entry && typeof entry.code === 'string' && entry.product)
      .map((entry) => {
        const imageUrl = sanitizeImageUrl(entry.imageUrl || entry.product?.image_front_small_url)
        return {
          ...entry,
          ...(imageUrl ? { imageUrl } : {}),
          addedToForage: Boolean(entry.addedToForage),
        }
      })
  } catch {
    return []
  }
}

function writeHistory(key, next, storage) {
  if (!storage || !key) return { ok: false, entries: next }
  try {
    storage.setItem(key, JSON.stringify(next))
    return { ok: true, entries: next }
  } catch (err) {
    if (isQuotaError(err) && next.length > 1) {
      // Prune oldest entries and retry once when localStorage hits quota.
      const pruned = next.slice(0, Math.max(1, Math.floor(next.length / 2)))
      try {
        storage.setItem(key, JSON.stringify(pruned))
        return { ok: true, entries: pruned, pruned: true }
      } catch {
        return { ok: false, entries: next }
      }
    }
    return { ok: false, entries: next }
  }
}

export function recordHistoryEntry(product, { userId, storage = getStorage(), now = Date.now() } = {}) {
  const key = getHistoryStorageKey(userId)
  const code = String(product?.code ?? '').trim()
  if (!key || !code || !product) {
    return { ok: false, entries: readHistory(userId, storage) }
  }

  const existingList = readHistory(userId, storage)
  const prev = existingList.find((entry) => entry.code === code)
  const current = existingList.filter((entry) => entry.code !== code)
  const imageUrl = sanitizeImageUrl(product?.image_front_small_url || prev?.imageUrl)

  const entry = {
    code,
    scannedAt: new Date(now).toISOString(),
    ...(imageUrl ? { imageUrl } : {}),
    addedToForage: Boolean(prev?.addedToForage),
    ...(prev?.addedAt ? { addedAt: prev.addedAt } : {}),
    product,
  }
  const next = [entry, ...current].slice(0, MAX_ENTRIES)
  return writeHistory(key, next, storage)
}

export function markHistoryAddedToForage(code, { userId, storage = getStorage(), now = Date.now() } = {}) {
  const key = getHistoryStorageKey(userId)
  const cleanCode = String(code ?? '').trim()
  if (!key || !cleanCode) {
    return { ok: false, entries: readHistory(userId, storage) }
  }

  const next = readHistory(userId, storage).map((entry) =>
    entry.code === cleanCode
      ? { ...entry, addedToForage: true, addedAt: new Date(now).toISOString() }
      : entry,
  )
  return writeHistory(key, next, storage)
}

export function removeHistoryEntry(code, { userId, storage = getStorage() } = {}) {
  const key = getHistoryStorageKey(userId)
  if (!key) return { ok: false, entries: [] }
  const next = readHistory(userId, storage).filter((entry) => entry.code !== code)
  return writeHistory(key, next, storage)
}

export function clearHistory({ userId, storage = getStorage() } = {}) {
  const key = getHistoryStorageKey(userId)
  if (!key || !storage) return { ok: false, entries: [] }
  try {
    storage.removeItem(key)
    return { ok: true, entries: [] }
  } catch {
    return { ok: false, entries: [] }
  }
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
