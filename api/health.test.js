import { describe, expect, it } from 'vitest'
import { createHealthHandler } from './health.js'

function createMockRes() {
  const headers = {}
  return {
    statusCode: 200,
    headers,
    body: null,
    setHeader(name, value) {
      headers[name.toLowerCase()] = value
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

describe('GET /api/health', () => {
  it('returns 200 ok with ISO timestamp and no-store cache header', () => {
    const fixed = new Date('2026-12-28T01:28:00.000Z')
    const handler = createHealthHandler({ now: () => fixed })
    const res = createMockRes()

    handler({ method: 'GET' }, res)

    expect(res.statusCode).toBe(200)
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.body).toEqual({
      status: 'ok',
      timestamp: '2026-12-28T01:28:00.000Z',
    })
  })

  it('rejects non-GET requests with 405 and Allow: GET', () => {
    const handler = createHealthHandler()
    const res = createMockRes()

    handler({ method: 'POST' }, res)

    expect(res.statusCode).toBe(405)
    expect(res.headers.allow).toBe('GET')
    expect(res.headers['cache-control']).toBe('no-store')
    expect(res.body?.error).toBe('method_not_allowed')
  })
})
