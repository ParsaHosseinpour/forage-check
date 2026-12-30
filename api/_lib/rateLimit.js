/**
 * Lightweight, memory-bounded sliding-window rate limiter for Vercel serverless
 * functions ($0 extra infra). Protects warm instances from burst loops and auth
 * flooding. Maintains LRU order on hits so flooding > maxKeys cannot evict
 * actively rate-limited keys. Pair with Vercel Firewall rate limiting for
 * distributed edge caps.
 */
export function createRateLimiter({ maxRequests, windowMs, maxKeys = 5_000 }) {
  const buckets = new Map()

  const touch = (key, timestamps) => {
    buckets.delete(key)
    buckets.set(key, timestamps)
  }

  const prune = (now) => {
    const cutoff = now - windowMs
    for (const [key, timestamps] of buckets) {
      const fresh = timestamps.filter((t) => t > cutoff)
      if (fresh.length === 0) buckets.delete(key)
      else if (fresh.length !== timestamps.length) buckets.set(key, fresh)
    }
    while (buckets.size > maxKeys) {
      const oldestKey = buckets.keys().next().value
      buckets.delete(oldestKey)
    }
  }

  return {
    consume(key, now = Date.now()) {
      const safeKey = String(key || 'unknown').slice(0, 128)
      const cutoff = now - windowMs
      const prev = buckets.get(safeKey) || []
      const fresh = prev.filter((t) => t > cutoff)

      if (fresh.length >= maxRequests) {
        const retryAfterMs = Math.max(1_000, fresh[0] + windowMs - now)
        touch(safeKey, fresh)
        return { allowed: false, remaining: 0, retryAfterSec: Math.ceil(retryAfterMs / 1_000) }
      }

      fresh.push(now)
      touch(safeKey, fresh)

      if (buckets.size > maxKeys) prune(now)

      return { allowed: true, remaining: Math.max(0, maxRequests - fresh.length), retryAfterSec: 0 }
    },

    check(key, now = Date.now()) {
      const safeKey = String(key || 'unknown').slice(0, 128)
      const cutoff = now - windowMs
      const prev = buckets.get(safeKey)
      if (!prev) return { allowed: true, remaining: maxRequests, retryAfterSec: 0 }
      const fresh = prev.filter((t) => t > cutoff)
      if (fresh.length === 0) {
        buckets.delete(safeKey)
        return { allowed: true, remaining: maxRequests, retryAfterSec: 0 }
      }
      touch(safeKey, fresh)
      if (fresh.length >= maxRequests) {
        const retryAfterMs = Math.max(1_000, fresh[0] + windowMs - now)
        return { allowed: false, remaining: 0, retryAfterSec: Math.ceil(retryAfterMs / 1_000) }
      }
      return { allowed: true, remaining: maxRequests - fresh.length, retryAfterSec: 0 }
    },

    reset() {
      buckets.clear()
    },
  }
}
