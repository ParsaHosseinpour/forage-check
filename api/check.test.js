import { describe, expect, it, vi } from 'vitest'
import { OFF_FIELDS, OPEN_FOOD_FACTS_ORIGIN, USER_AGENT, createCheckHandler } from './check.js'
import { FOUND_TTL_MS, NOT_FOUND_TTL_MS } from './_lib/nutritionCache.js'
import { createRateLimiter } from './_lib/rateLimit.js'

const AUTH_OK = async () => ({ ok: true, user: { id: 'user-123' } })
const AUTH_401 = async () => ({ ok: false, status: 401, error: 'missing_token', message: 'Missing token' })

function makeJsonResponse(payload, { status = 200, contentType = 'application/json; charset=utf-8', headers = {} } = {}) {
  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload)
  const lowerHeaders = Object.fromEntries(
    Object.entries({ 'content-type': contentType, ...headers }).map(([k, v]) => [k.toLowerCase(), v]),
  )
  return {
    ok: status >= 200 && status < 300,
    status,
    type: 'basic',
    headers: {
      get: (k) => lowerHeaders[String(k).toLowerCase()] ?? null,
    },
    text: async () => raw,
    json: async () => JSON.parse(raw),
  }
}

function mockReq({
  method = 'GET',
  query = {},
  url = '/api/check',
  ip = '198.51.100.10',
  authorization = 'Bearer valid-jwt',
} = {}) {
  const headers = { 'x-forwarded-for': ip }
  if (authorization) headers.authorization = authorization
  return { method, query, url, headers }
}

function mockRes() {
  const headers = {}
  return {
    statusCode: 200,
    headers,
    body: undefined,
    setHeader(k, v) {
      headers[k.toLowerCase()] = v
    },
    status(code) {
      this.statusCode = code
      return this
    },
    json(payload) {
      this.body = payload
      return this
    },
  }
}

function createMockCache(initial = {}) {
  const store = new Map(Object.entries(initial))
  return {
    store,
    read: vi.fn(async (code) => store.get(code) ?? null),
    writeFound: vi.fn(async (code, product, ttlMs) => {
      store.set(code, { code, status: 'found', ...product, expires_at: new Date(Date.now() + ttlMs).toISOString() })
    }),
    writeNotFound: vi.fn(async (code, ttlMs) => {
      store.set(code, { code, status: 'not_found', product_name: null, expires_at: new Date(Date.now() + ttlMs).toISOString() })
    }),
    touchHit: vi.fn(async () => {}),
  }
}

describe('api/check', () => {
  it('requests energy_unit from Open Food Facts API v3', () => {
    expect(OFF_FIELDS.split(',')).toContain('energy_unit')
  })

  it('rejects non-GET requests with 405 and Allow: GET', async () => {
    const handler = createCheckHandler({ authenticate: AUTH_OK, cache: null, fetchImpl: vi.fn() })
    const res = mockRes()
    await handler(mockReq({ method: 'POST', query: { code: '3017620422003' } }), res)
    expect(res.statusCode).toBe(405)
    expect(res.headers.allow).toBe('GET')
    expect(res.headers.vary).toBe('Authorization')
  })

  it('requires a valid Supabase Bearer JWT (401)', async () => {
    const handler = createCheckHandler({ authenticate: AUTH_401, cache: null, fetchImpl: vi.fn() })
    const res = mockRes()
    await handler(mockReq({ authorization: '', query: { code: '3017620422003' } }), res)
    expect(res.statusCode).toBe(401)
    expect(res.headers['www-authenticate']).toContain('Bearer')
  })

  it('validates barcode format (8 to 14 digits) and raw length <= 64 with 400', async () => {
    const fetchImpl = vi.fn()
    const handler = createCheckHandler({ authenticate: AUTH_OK, cache: null, fetchImpl })

    for (const bad of ['', '1234567', '123456789012345', 'abc12345', `${' '.repeat(60)}12345678`]) {
      const res = mockRes()
      await handler(mockReq({ query: { code: bad } }), res)
      expect(res.statusCode).toBe(400)
    }
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('serves fresh found cache hits immediately without calling Open Food Facts', async () => {
    const nowMs = Date.parse('2026-12-27T07:00:00Z')
    const cache = createMockCache({
      '3017620422003': {
        code: '3017620422003',
        status: 'found',
        product_name: 'Hazelnut Spread',
        nutriscore_grade: 'e',
        nova_group: 4,
        expires_at: new Date(nowMs + 60_000).toISOString(),
      },
    })
    const fetchImpl = vi.fn()
    const handler = createCheckHandler({ authenticate: AUTH_OK, cache, fetchImpl, now: () => nowMs })
    const res = mockRes()

    await handler(mockReq({ query: { code: '3017 6204-22003' } }), res)
    expect(res.statusCode).toBe(200)
    expect(res.headers['x-forage-cache']).toBe('hit')
    expect(res.headers['cache-control']).toBe('private, max-age=3600')
    expect(cache.touchHit).toHaveBeenCalledWith('3017620422003')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('serves fresh negative cache hits with 404 and negative-hit header', async () => {
    const nowMs = Date.parse('2026-12-27T07:00:00Z')
    const cache = createMockCache({
      '99999999': {
        code: '99999999',
        status: 'not_found',
        product_name: null,
        expires_at: new Date(nowMs + 60_000).toISOString(),
      },
    })
    const fetchImpl = vi.fn()
    const handler = createCheckHandler({ authenticate: AUTH_OK, cache, fetchImpl, now: () => nowMs })
    const res = mockRes()

    await handler(mockReq({ query: { code: '99999999' } }), res)
    expect(res.statusCode).toBe(404)
    expect(res.headers['x-forage-cache']).toBe('negative-hit')
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('fetches Open Food Facts API v3 with redirect manual, User-Agent, and caches for 30 days', async () => {
    const nowMs = Date.parse('2026-12-27T07:00:00Z')
    const cache = createMockCache()
    const fetchImpl = vi.fn(async () =>
      makeJsonResponse({
        status: 'success',
        product: {
          code: '00005449000000996',
          product_name: 'Sparkling Water',
          brands: 'Clear',
          quantity: '500 ml',
          nutriscore_grade: 'a',
          nova_group: 1,
          nutriments: { 'energy-kcal_100g': 0, sugars_100g: 0, salt_100g: 0 },
          allergens_tags: [],
          additives_tags: [],
          ingredients_text: 'Carbonated water.',
        },
      }),
    )

    const handler = createCheckHandler({ authenticate: AUTH_OK, cache, fetchImpl, now: () => nowMs })
    const res = mockRes()
    await handler(mockReq({ query: { code: '5449000000996' } }), res)

    expect(fetchImpl).toHaveBeenCalledTimes(1)
    const [url, init] = fetchImpl.mock.calls[0]
    expect(url).toBe(`${OPEN_FOOD_FACTS_ORIGIN}/api/v3/product/5449000000996?fields=${OFF_FIELDS}`)
    expect(init.redirect).toBe('manual')
    expect(init.headers['User-Agent']).toBe(USER_AGENT)
    expect(res.statusCode).toBe(200)
    expect(res.headers['x-forage-cache']).toBe('miss')
    expect(res.headers['cache-control']).toBe('private, max-age=3600')
    expect(res.body.product.code).toBe('5449000000996')
    expect(cache.writeFound).toHaveBeenCalledWith(
      '5449000000996',
      expect.objectContaining({ code: '5449000000996', product_name: 'Sparkling Water', nutriscore_grade: 'a', nova_group: 1 }),
      FOUND_TTL_MS,
    )
  })

  it('caches upstream 404 responses for 7 days when no stale product exists', async () => {
    const cache = createMockCache()
    const fetchImpl = vi.fn(async () => ({ ok: false, status: 404 }))
    const handler = createCheckHandler({ authenticate: AUTH_OK, cache, fetchImpl })
    const res = mockRes()

    await handler(mockReq({ query: { code: '11112222' } }), res)
    expect(res.statusCode).toBe(404)
    expect(cache.writeNotFound).toHaveBeenCalledWith('11112222', NOT_FOUND_TTL_MS)
  })

  it('rejects 3xx redirects, non-JSON content types, and oversized upstream bodies', async () => {
    const cache = createMockCache()
    const badResponses = [
      async () => ({ ok: false, status: 302, type: 'basic', headers: { get: () => null } }),
      async () => ({ ok: true, status: 200, type: 'opaqueredirect', headers: { get: () => null } }),
      async () => makeJsonResponse('<html>oops</html>', { contentType: 'text/html' }),
      async () => makeJsonResponse({ status: 'success', product: { product_name: 'Huge' } }, { headers: { 'content-length': String(2_000_000) } }),
      async () => makeJsonResponse('x'.repeat(2_000)),
    ]

    for (const impl of badResponses) {
      const handler = createCheckHandler({
        authenticate: AUTH_OK,
        cache,
        fetchImpl: vi.fn(impl),
        maxUpstreamBytes: 512,
      })
      const res = mockRes()
      await handler(mockReq({ query: { code: '12345678' } }), res)
      expect(res.statusCode).toBe(503)
    }
    expect(cache.writeNotFound).not.toHaveBeenCalled()
    expect(cache.writeFound).not.toHaveBeenCalled()
  })

  it('preserves stale found cache on 429, 5xx, timeout, 404, failure, non-success 200, invalid JSON, or missing product_name', async () => {
    const nowMs = Date.parse('2026-12-27T07:00:00Z')
    const cache = createMockCache({
      '12345678': {
        code: '12345678',
        status: 'found',
        product_name: 'Cheddar Cheese',
        nutriscore_grade: 'd',
        nova_group: 3,
        expires_at: new Date(nowMs - 10_000).toISOString(),
      },
    })

    const badImpls = [
      async () => ({ ok: false, status: 429 }),
      async () => ({ ok: false, status: 503 }),
      async () => ({ ok: false, status: 404 }),
      async () => {
        throw new Error('AbortError')
      },
      async () => makeJsonResponse({ status: 'failure' }),
      async () => makeJsonResponse({ status: 'success_with_warnings', product: { product_name: 'Partial' } }),
      async () => makeJsonResponse({ status: 'success', product: { brands: 'No Name' } }),
      async () => makeJsonResponse('{invalid-json'),
    ]

    for (const impl of badImpls) {
      const handler = createCheckHandler({ authenticate: AUTH_OK, cache, fetchImpl: vi.fn(impl), now: () => nowMs })
      const res = mockRes()
      await handler(mockReq({ query: { code: '12345678' } }), res)
      expect(res.statusCode).toBe(200)
      expect(res.headers['x-forage-cache']).toBe('stale')
      expect(res.body.product.product_name).toBe('Cheddar Cheese')
    }

    expect(cache.writeFound).not.toHaveBeenCalled()
    expect(cache.writeNotFound).not.toHaveBeenCalled()
  })

  it('honors upstream Retry-After cooldown on 429 and 503', async () => {
    let nowMs = Date.parse('2026-12-27T07:00:00Z')
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status: 429,
      headers: { get: (k) => (k.toLowerCase() === 'retry-after' ? '15' : null) },
    }))
    const handler = createCheckHandler({ authenticate: AUTH_OK, cache: null, fetchImpl, now: () => nowMs })

    const r1 = mockRes()
    await handler(mockReq({ query: { code: '12345678' } }), r1)
    expect(r1.statusCode).toBe(503)
    expect(fetchImpl).toHaveBeenCalledTimes(1)

    nowMs += 5_000
    const r2 = mockRes()
    await handler(mockReq({ query: { code: '87654321' } }), r2)
    expect(r2.statusCode).toBe(503)
    expect(r2.headers['retry-after']).toBe('10')
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('enforces per-user upstream miss cap without starving other users', async () => {
    const nowMs = Date.parse('2026-12-27T07:00:00Z')
    const fetchImpl = vi.fn(async () => ({ ok: false, status: 502 }))
    let currentUser = 'user-a'
    const handler = createCheckHandler({
      authenticate: async () => ({ ok: true, user: { id: currentUser } }),
      cache: null,
      fetchImpl,
      userUpstreamLimiter: createRateLimiter({ maxRequests: 2, windowMs: 60_000 }),
      upstreamLimiter: createRateLimiter({ maxRequests: 15, windowMs: 60_000 }),
      now: () => nowMs,
    })

    for (const code of ['11111111', '22222222']) {
      const res = mockRes()
      await handler(mockReq({ query: { code } }), res)
      expect(res.statusCode).toBe(503)
    }
    const blockedA = mockRes()
    await handler(mockReq({ query: { code: '33333333' } }), blockedA)
    expect(blockedA.statusCode).toBe(429)
    expect(fetchImpl).toHaveBeenCalledTimes(2)

    currentUser = 'user-b'
    const allowedB = mockRes()
    await handler(mockReq({ query: { code: '44444444' } }), allowedB)
    expect(allowedB.statusCode).toBe(503)
    expect(fetchImpl).toHaveBeenCalledTimes(3)
  })

  it('enforces strict global upstream rate limit while allowing cache hits', async () => {
    const nowMs = Date.parse('2026-12-27T07:00:00Z')
    const cache = createMockCache({
      '22223333': {
        code: '22223333',
        status: 'found',
        product_name: 'Cached Oats',
        expires_at: new Date(nowMs + 60_000).toISOString(),
      },
    })
    const upstreamLimiter = createRateLimiter({ maxRequests: 1, windowMs: 60_000 })
    const fetchImpl = vi.fn(async () => ({ ok: false, status: 502 }))
    const handler = createCheckHandler({
      authenticate: AUTH_OK,
      cache,
      fetchImpl,
      upstreamLimiter,
      now: () => nowMs,
    })

    const miss1 = mockRes()
    await handler(mockReq({ query: { code: '44445555' } }), miss1)
    expect(miss1.statusCode).toBe(503)

    const miss2 = mockRes()
    await handler(mockReq({ query: { code: '66667777' } }), miss2)
    expect(miss2.statusCode).toBe(429)
    expect(fetchImpl).toHaveBeenCalledTimes(1)

    const hit = mockRes()
    await handler(mockReq({ query: { code: '22223333' } }), hit)
    expect(hit.statusCode).toBe(200)
    expect(hit.headers['x-forage-cache']).toBe('hit')
  })
})
