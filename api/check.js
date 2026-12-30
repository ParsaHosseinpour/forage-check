import { authenticateRequest, getClientIp } from './_lib/auth.js'
import {
  FOUND_TTL_MS,
  NOT_FOUND_TTL_MS,
  createNutritionCacheClient,
  rowToProduct,
  sanitizeProductPayload,
} from './_lib/nutritionCache.js'
import { createRateLimiter } from './_lib/rateLimit.js'

export const OPEN_FOOD_FACTS_ORIGIN = 'https://world.openfoodfacts.org'
export const USER_AGENT = 'ForageCheck/1.0 (forages.cv)'
export const OFF_FIELDS = [
  'code',
  'product_name',
  'product_name_en',
  'generic_name',
  'brands',
  'quantity',
  'categories_tags',
  'nutriscore_grade',
  'nova_group',
  'nutriments',
  'energy_unit',
  'allergens_tags',
  'additives_tags',
  'ingredients_text',
  'image_front_small_url',
].join(',')

const BARCODE_RE = /^\d{8,14}$/
const MAX_RAW_CODE_LENGTH = 64
const UPSTREAM_TIMEOUT_MS = 6_000
const MAX_UPSTREAM_BYTES = 1_048_576 // 1 MB hard cap
const UPSTREAM_BUCKET = 'off-v3-upstream'
const MAX_COOLDOWN_SEC = 60
const DEFAULT_429_COOLDOWN_SEC = 10

// Rate limits:
//   - Generous per-user budget (cache hits remain instant while browsing)
//   - Per-user upstream miss cap (prevents one user from starving the global budget)
//   - Strict 15 req/min global upstream cap on actual Open Food Facts misses
const DEFAULT_USER_RATE_LIMIT = { maxRequests: 60, windowMs: 60_000 }
const DEFAULT_USER_UPSTREAM_RATE_LIMIT = { maxRequests: 6, windowMs: 60_000 }
const DEFAULT_UPSTREAM_RATE_LIMIT = { maxRequests: 15, windowMs: 60_000 }
const DEFAULT_AUTH_FAIL_LIMIT = { maxRequests: 20, windowMs: 60_000 }

function parseRetryAfterSec(headerValue, nowMs) {
  if (!headerValue) return null
  const raw = String(headerValue).trim()
  if (!raw) return null
  if (/^\d+$/.test(raw)) {
    const secs = Number(raw)
    return Number.isFinite(secs) && secs > 0 ? Math.min(MAX_COOLDOWN_SEC, secs) : null
  }
  const dateMs = Date.parse(raw)
  if (Number.isFinite(dateMs)) {
    const diffSec = Math.ceil((dateMs - nowMs) / 1_000)
    return diffSec > 0 ? Math.min(MAX_COOLDOWN_SEC, diffSec) : null
  }
  return null
}

async function readJsonWithLimit(upstream, maxBytes) {
  const contentType = String(upstream.headers?.get?.('content-type') || '').toLowerCase()
  if (!contentType.includes('application/json')) {
    return { ok: false, reason: 'bad_content_type' }
  }

  const contentLength = Number(upstream.headers?.get?.('content-length') || '')
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return { ok: false, reason: 'too_large' }
  }

  let rawText
  if (upstream.body && typeof upstream.body.getReader === 'function') {
    const reader = upstream.body.getReader()
    const chunks = []
    let totalBytes = 0
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        totalBytes += value.byteLength
        if (totalBytes > maxBytes) {
          await reader.cancel().catch(() => {})
          return { ok: false, reason: 'too_large' }
        }
        chunks.push(value)
      }
    } finally {
      reader.releaseLock?.()
    }
    const merged = Buffer.concat(chunks.map((c) => Buffer.from(c)))
    rawText = merged.toString('utf8')
  } else if (typeof upstream.text === 'function') {
    rawText = await upstream.text()
    if (Buffer.byteLength(rawText, 'utf8') > maxBytes) {
      return { ok: false, reason: 'too_large' }
    }
  } else if (typeof upstream.json === 'function') {
    const parsed = await upstream.json()
    const serialized = JSON.stringify(parsed)
    if (Buffer.byteLength(serialized, 'utf8') > maxBytes) {
      return { ok: false, reason: 'too_large' }
    }
    return { ok: true, data: parsed }
  } else {
    return { ok: false, reason: 'unreadable' }
  }

  try {
    return { ok: true, data: JSON.parse(rawText) }
  } catch {
    return { ok: false, reason: 'invalid_json' }
  }
}

/**
 * Authenticated serverless proxy for Open Food Facts API v3 product nutrition
 * and label lookups, backed by `public.product_nutrition_cache`.
 */
export function createCheckHandler({
  authenticate = authenticateRequest,
  cache = undefined, // undefined -> lazy service-role client; null -> bypass
  fetchImpl = fetch,
  userLimiter = createRateLimiter(DEFAULT_USER_RATE_LIMIT),
  userUpstreamLimiter = createRateLimiter(DEFAULT_USER_UPSTREAM_RATE_LIMIT),
  upstreamLimiter = createRateLimiter(DEFAULT_UPSTREAM_RATE_LIMIT),
  authFailLimiter = createRateLimiter(DEFAULT_AUTH_FAIL_LIMIT),
  timeoutMs = UPSTREAM_TIMEOUT_MS,
  maxUpstreamBytes = MAX_UPSTREAM_BYTES,
  now = () => Date.now(),
} = {}) {
  let resolvedCache = cache
  let upstreamCooldownUntil = 0

  const getCache = () => {
    if (resolvedCache === undefined) {
      resolvedCache = createNutritionCacheClient({ now })
    }
    return resolvedCache
  }

  return async function handler(req, res) {
    res.setHeader('Vary', 'Authorization')

    if (req.method !== 'GET') {
      res.setHeader('Allow', 'GET')
      res.setHeader('Cache-Control', 'no-store')
      return res.status(405).json({
        error: 'method_not_allowed',
        message: 'Method not allowed. Use GET /api/check?code=<digits>.',
      })
    }

    const clientIp = getClientIp(req)
    const authGate = authFailLimiter.check(clientIp, now())
    if (!authGate.allowed) {
      res.setHeader('Retry-After', String(authGate.retryAfterSec))
      res.setHeader('Cache-Control', 'no-store')
      return res.status(429).json({
        error: 'rate_limited',
        message: 'Too many failed authentication attempts. Please wait and try again.',
      })
    }

    const auth = await authenticate(req)
    if (!auth.ok) {
      if (auth.status === 401) {
        authFailLimiter.consume(clientIp, now())
        res.setHeader('WWW-Authenticate', 'Bearer realm="Forage Check"')
      }
      res.setHeader('Cache-Control', 'no-store')
      return res.status(auth.status).json({
        error: auth.error,
        message: auth.status === 401 ? 'Please sign in to look up products.' : auth.message,
      })
    }

    const rawCode = extractCodeParam(req)
    if (rawCode.length > MAX_RAW_CODE_LENGTH) {
      res.setHeader('Cache-Control', 'no-store')
      return res.status(400).json({
        error: 'invalid_barcode',
        message: 'Barcode must be 8 to 14 digits.',
      })
    }

    const digits = rawCode.replace(/[\s-]+/g, '')
    if (!BARCODE_RE.test(digits)) {
      res.setHeader('Cache-Control', 'no-store')
      return res.status(400).json({
        error: 'invalid_barcode',
        message: 'Barcode must be 8 to 14 digits.',
      })
    }

    const userKey = auth.user?.id || clientIp
    const currentNow = now()

    // Tier 1: generous per-user request cap (cache hits stay snappy).
    const userGate = userLimiter.consume(userKey, currentNow)
    if (!userGate.allowed) {
      res.setHeader('Retry-After', String(userGate.retryAfterSec))
      res.setHeader('Cache-Control', 'no-store')
      return res.status(429).json({
        error: 'rate_limited',
        message: 'Too many product lookups. Please wait a moment and try again.',
      })
    }

    // Layer 2: shared Supabase cache (zero OFF requests on fresh hit/miss).
    const cacheClient = getCache()
    let staleProduct = null
    if (cacheClient) {
      const cached = await cacheClient.read(digits)
      if (cached) {
        const expiresMs = Date.parse(cached.expires_at || '')
        const isFresh = Number.isFinite(expiresMs) && expiresMs > currentNow
        if (cached.status === 'found') {
          const product = rowToProduct(cached)
          if (product && isFresh) {
            await cacheClient.touchHit(digits)
            res.setHeader('X-Forage-Cache', 'hit')
            res.setHeader('Cache-Control', 'private, max-age=3600')
            return res.status(200).json({ found: true, product })
          }
          if (product) staleProduct = product
        } else if (cached.status === 'not_found' && isFresh) {
          await cacheClient.touchHit(digits)
          res.setHeader('X-Forage-Cache', 'negative-hit')
          res.setHeader('Cache-Control', 'private, max-age=300')
          return res.status(404).json({
            found: false,
            code: digits,
            error: 'not_found',
            message: 'No product found for this barcode.',
          })
        }
      }
    }

    const cacheStatusHeader = cacheClient ? 'miss' : 'bypass'

    const serveStaleOrFail = (status, body) => {
      if (staleProduct) {
        res.setHeader('X-Forage-Cache', 'stale')
        res.setHeader('Cache-Control', 'private, max-age=300')
        return res.status(200).json({ found: true, product: staleProduct })
      }
      res.setHeader('X-Forage-Cache', cacheStatusHeader)
      res.setHeader('Cache-Control', 'no-store')
      return res.status(status).json(body)
    }

    // Honor any active upstream Retry-After cooldown.
    if (upstreamCooldownUntil > currentNow) {
      if (!staleProduct) {
        const waitSec = Math.max(1, Math.ceil((upstreamCooldownUntil - currentNow) / 1_000))
        res.setHeader('Retry-After', String(waitSec))
      }
      return serveStaleOrFail(503, {
        found: false,
        code: digits,
        error: 'upstream_unavailable',
        message: 'Product lookup is temporarily cooling down. Please try again in a moment.',
      })
    }

    // Tier 2a: per-user upstream miss cap so one account cannot starve others.
    const userMissCheck = userUpstreamLimiter.check(userKey, currentNow)
    if (!userMissCheck.allowed) {
      if (!staleProduct) {
        res.setHeader('Retry-After', String(userMissCheck.retryAfterSec))
      }
      return serveStaleOrFail(429, {
        found: false,
        code: digits,
        error: 'rate_limited',
        message: 'Too many new barcode lookups right now. Please wait a moment and try again.',
      })
    }

    // Tier 2b: global upstream Open Food Facts cap (15 req/min on actual misses).
    const globalMissCheck = upstreamLimiter.check(UPSTREAM_BUCKET, currentNow)
    if (!globalMissCheck.allowed) {
      if (!staleProduct) {
        res.setHeader('Retry-After', String(globalMissCheck.retryAfterSec))
      }
      return serveStaleOrFail(429, {
        found: false,
        code: digits,
        error: 'rate_limited',
        message: 'Product lookup is temporarily busy. Please wait a moment and try again.',
      })
    }

    userUpstreamLimiter.consume(userKey, currentNow)
    upstreamLimiter.consume(UPSTREAM_BUCKET, currentNow)

    // Layer 3: Open Food Facts API v3.
    const url = `${OPEN_FOOD_FACTS_ORIGIN}/api/v3/product/${encodeURIComponent(digits)}?fields=${OFF_FIELDS}`
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)

    try {
      const upstream = await fetchImpl(url, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
        },
        signal: controller.signal,
      })

      if (upstream.type === 'opaqueredirect' || (upstream.status >= 300 && upstream.status < 400)) {
        return serveStaleOrFail(503, {
          found: false,
          code: digits,
          error: 'upstream_unavailable',
          message: 'Product lookup is temporarily unavailable. Please try again in a moment.',
        })
      }

      if (upstream.status === 404) {
        if (cacheClient && !staleProduct) {
          await cacheClient.writeNotFound(digits, NOT_FOUND_TTL_MS)
        }
        if (staleProduct) {
          return serveStaleOrFail(404, {
            found: false,
            code: digits,
            error: 'not_found',
            message: 'No product found for this barcode.',
          })
        }
        res.setHeader('X-Forage-Cache', cacheStatusHeader)
        res.setHeader('Cache-Control', 'private, max-age=300')
        return res.status(404).json({
          found: false,
          code: digits,
          error: 'not_found',
          message: 'No product found for this barcode.',
        })
      }

      if (upstream.status === 429 || upstream.status >= 500 || !upstream.ok) {
        if (upstream.status === 429 || upstream.status === 503) {
          const retryAfter = parseRetryAfterSec(upstream.headers?.get?.('retry-after'), now())
          const cooldownSec = retryAfter ?? (upstream.status === 429 ? DEFAULT_429_COOLDOWN_SEC : 0)
          if (cooldownSec > 0) {
            upstreamCooldownUntil = Math.max(upstreamCooldownUntil, now() + cooldownSec * 1_000)
          }
        }
        return serveStaleOrFail(503, {
          found: false,
          code: digits,
          error: 'upstream_unavailable',
          message: 'Product lookup is temporarily unavailable. Please try again in a moment.',
        })
      }

      const parsedBody = await readJsonWithLimit(upstream, maxUpstreamBytes)
      if (!parsedBody.ok) {
        return serveStaleOrFail(503, {
          found: false,
          code: digits,
          error: 'upstream_unavailable',
          message: 'Product lookup is temporarily unavailable. Please try again in a moment.',
        })
      }

      const data = parsedBody.data
      if (data?.status === 'failure') {
        if (staleProduct) {
          return serveStaleOrFail(503, {
            found: false,
            code: digits,
            error: 'upstream_unavailable',
            message: 'Product lookup is temporarily unavailable. Please try again in a moment.',
          })
        }
        if (cacheClient) await cacheClient.writeNotFound(digits, NOT_FOUND_TTL_MS)
        res.setHeader('X-Forage-Cache', cacheStatusHeader)
        res.setHeader('Cache-Control', 'private, max-age=300')
        return res.status(404).json({
          found: false,
          code: digits,
          error: 'not_found',
          message: 'No product found for this barcode.',
        })
      }

      if (data?.status !== 'success') {
        return serveStaleOrFail(503, {
          found: false,
          code: digits,
          error: 'upstream_unavailable',
          message: 'Product lookup is temporarily unavailable. Please try again in a moment.',
        })
      }

      const normalized = sanitizeProductPayload(data?.product, digits)
      if (!normalized) {
        // Never replace a good stale cache entry with not_found on an incomplete 200 payload.
        if (staleProduct) {
          return serveStaleOrFail(503, {
            found: false,
            code: digits,
            error: 'upstream_unavailable',
            message: 'Product lookup is temporarily unavailable. Please try again in a moment.',
          })
        }
        if (cacheClient) await cacheClient.writeNotFound(digits, NOT_FOUND_TTL_MS)
        res.setHeader('X-Forage-Cache', cacheStatusHeader)
        res.setHeader('Cache-Control', 'private, max-age=300')
        return res.status(404).json({
          found: false,
          code: digits,
          error: 'not_found',
          message: 'No product found for this barcode.',
        })
      }

      if (cacheClient) await cacheClient.writeFound(digits, normalized, FOUND_TTL_MS)

      res.setHeader('X-Forage-Cache', cacheStatusHeader)
      res.setHeader('Cache-Control', 'private, max-age=3600')
      return res.status(200).json({ found: true, product: normalized })
    } catch {
      return serveStaleOrFail(503, {
        found: false,
        code: digits,
        error: 'upstream_unavailable',
        message: 'Product lookup is temporarily unavailable. Please try again in a moment.',
      })
    } finally {
      clearTimeout(timer)
    }
  }
}

function extractCodeParam(req) {
  if (req?.query && req.query.code != null) {
    return Array.isArray(req.query.code) ? String(req.query.code[0] ?? '') : String(req.query.code)
  }
  const rawUrl = String(req?.url || '')
  if (!rawUrl.includes('?')) return ''
  try {
    const u = new URL(rawUrl, 'http://localhost')
    return u.searchParams.get('code') || ''
  } catch {
    return ''
  }
}

export default createCheckHandler()
