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
  'allergens_tags',
  'additives_tags',
  'ingredients_text',
  'image_front_small_url',
].join(',')

const BARCODE_RE = /^\d{8,14}$/
const UPSTREAM_TIMEOUT_MS = 6_000
const UPSTREAM_BUCKET = 'off-v3-upstream'

// Two-tier rate limiting:
//   - Generous per-user budget (cache hits remain instant while browsing)
//   - Strict 15 req/min upstream budget on actual Open Food Facts misses
const DEFAULT_USER_RATE_LIMIT = { maxRequests: 60, windowMs: 60_000 }
const DEFAULT_UPSTREAM_RATE_LIMIT = { maxRequests: 15, windowMs: 60_000 }
const DEFAULT_AUTH_FAIL_LIMIT = { maxRequests: 20, windowMs: 60_000 }

/**
 * Authenticated serverless proxy for Open Food Facts API v3 product nutrition
 * and label lookups, backed by `public.product_nutrition_cache`.
 */
export function createCheckHandler({
  authenticate = authenticateRequest,
  cache = undefined, // undefined -> lazy service-role client; null -> bypass
  fetchImpl = fetch,
  userLimiter = createRateLimiter(DEFAULT_USER_RATE_LIMIT),
  upstreamLimiter = createRateLimiter(DEFAULT_UPSTREAM_RATE_LIMIT),
  authFailLimiter = createRateLimiter(DEFAULT_AUTH_FAIL_LIMIT),
  timeoutMs = UPSTREAM_TIMEOUT_MS,
  now = () => Date.now(),
} = {}) {
  let resolvedCache = cache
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
    const digits = rawCode.replace(/[\s-]+/g, '')
    if (!BARCODE_RE.test(digits)) {
      res.setHeader('Cache-Control', 'no-store')
      return res.status(400).json({
        error: 'invalid_barcode',
        message: 'Barcode must be 8 to 14 digits.',
      })
    }

    // Tier 1: generous per-user request cap.
    const userGate = userLimiter.consume(auth.user?.id || clientIp, now())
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
        const isFresh = Number.isFinite(expiresMs) && expiresMs > now()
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

    // Tier 2: strict upstream Open Food Facts cap (15 req/min on actual misses).
    const upstreamGate = upstreamLimiter.consume(UPSTREAM_BUCKET, now())
    if (!upstreamGate.allowed) {
      if (!staleProduct) {
        res.setHeader('Retry-After', String(upstreamGate.retryAfterSec))
      }
      return serveStaleOrFail(429, {
        found: false,
        code: digits,
        error: 'rate_limited',
        message: 'Product lookup is temporarily busy. Please wait a moment and try again.',
      })
    }

    // Layer 3: Open Food Facts API v3.
    const url = `${OPEN_FOOD_FACTS_ORIGIN}/api/v3/product/${encodeURIComponent(digits)}?fields=${OFF_FIELDS}`
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)

    try {
      const upstream = await fetchImpl(url, {
        method: 'GET',
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'application/json',
        },
        signal: controller.signal,
      })

      if (upstream.status === 404) {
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

      if (upstream.status === 429 || upstream.status >= 500 || !upstream.ok) {
        return serveStaleOrFail(503, {
          found: false,
          code: digits,
          error: 'upstream_unavailable',
          message: 'Product lookup is temporarily unavailable. Please try again in a moment.',
        })
      }

      const data = await upstream.json()
      const normalized = data?.status === 'failure'
        ? null
        : sanitizeProductPayload(data?.product, digits)

      if (!normalized) {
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
