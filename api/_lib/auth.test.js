import { describe, expect, it, vi } from 'vitest'
import { authenticateRequest, extractBearerToken } from './auth.js'

describe('api/_lib/auth', () => {
  it('accepts only 3-segment base64url Bearer JWT shapes', () => {
    expect(extractBearerToken({ headers: { authorization: 'Bearer aaa.bbb.ccc' } })).toBe('aaa.bbb.ccc')
    expect(extractBearerToken({ headers: { authorization: 'Bearer a_1-b.c_2-d.e_3-f' } })).toBe('a_1-b.c_2-d.e_3-f')
    expect(extractBearerToken({ headers: { authorization: 'Bearer not-a-jwt' } })).toBeNull()
    expect(extractBearerToken({ headers: { authorization: 'Bearer a.b' } })).toBeNull()
    expect(extractBearerToken({ headers: { authorization: 'Bearer a.b.c.d' } })).toBeNull()
    expect(extractBearerToken({ headers: { authorization: 'Bearer a.b$.c' } })).toBeNull()
  })

  it('rejects malformed tokens before creating a Supabase client', async () => {
    const createClientImpl = vi.fn()
    const res = await authenticateRequest(
      { headers: { authorization: 'Bearer malformed' } },
      {
        createClientImpl,
        config: { url: 'https://example.supabase.co', anonKey: 'anon', configured: true },
      },
    )
    expect(res.ok).toBe(false)
    expect(res.status).toBe(401)
    expect(createClientImpl).not.toHaveBeenCalled()
  })

  it('aborts stalled Supabase Auth requests with timeout signal', async () => {
    let sawAbort = false
    const slowFetch = (_input, init) =>
      new Promise((_, reject) => {
        init.signal.addEventListener('abort', () => {
          sawAbort = true
          const err = new Error('Aborted')
          err.name = 'AbortError'
          reject(err)
        })
      })

    const createClientImpl = (_url, _key, options) => ({
      auth: {
        getUser: async () => {
          await options.global.fetch('https://example.supabase.co/auth/v1/user', {})
          return { data: { user: { id: 'u1' } }, error: null }
        },
      },
    })

    const res = await authenticateRequest(
      { headers: { authorization: 'Bearer aaa.bbb.ccc' } },
      {
        createClientImpl,
        fetchImpl: slowFetch,
        timeoutMs: 25,
        config: { url: 'https://example.supabase.co', anonKey: 'anon', configured: true },
      },
    )

    expect(sawAbort).toBe(true)
    expect(res.ok).toBe(false)
    expect(res.status).toBe(401)
  })
})
