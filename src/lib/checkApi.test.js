import { describe, expect, it, vi } from 'vitest'
import { lookupProduct } from './checkApi.js'

describe('checkApi', () => {
  it('returns aborted when signal aborts before or during a pending lookup', async () => {
    const preController = new AbortController()
    const neverCalledFetch = vi.fn()
    const prePromise = lookupProduct('3017620422003', {
      fetchImpl: neverCalledFetch,
      getToken: async () => 'jwt',
      signal: preController.signal,
    })
    preController.abort()
    expect(await prePromise).toEqual({ status: 'aborted', code: '3017620422003' })
    expect(neverCalledFetch).not.toHaveBeenCalled()

    const controller = new AbortController()
    let markStarted
    const started = new Promise((r) => { markStarted = r })
    const fetchImpl = vi.fn((_url, { signal }) => {
      markStarted()
      return new Promise((_, reject) => {
        if (signal.aborted) {
          const err = new Error('Aborted')
          err.name = 'AbortError'
          reject(err)
          return
        }
        signal.addEventListener('abort', () => {
          const err = new Error('Aborted')
          err.name = 'AbortError'
          reject(err)
        })
      })
    })

    const promise = lookupProduct('3017620422003', {
      fetchImpl,
      getToken: async () => 'jwt',
      signal: controller.signal,
    })
    await started
    controller.abort()
    expect(await promise).toEqual({ status: 'aborted', code: '3017620422003' })
  })

  it('surfaces Retry-After wait seconds on 429', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status: 429,
      headers: { get: (k) => (k.toLowerCase() === 'retry-after' ? '12' : null) },
    }))
    const res = await lookupProduct('3017620422003', { fetchImpl, getToken: async () => 'jwt' })
    expect(res.status).toBe('rate_limited')
    expect(res.retryAfterSec).toBe(12)
    expect(res.message).toContain('12s')
  })

  it('returns clear re-sign-in prompt on 401 and fetches a fresh token', async () => {
    const getToken = vi.fn(async () => 'fresh-jwt')
    const fetchImpl = vi.fn(async (_url, init) => {
      expect(init.headers.Authorization).toBe('Bearer fresh-jwt')
      return { ok: false, status: 401, headers: { get: () => null } }
    })
    const res = await lookupProduct('3017620422003', { fetchImpl, getToken })
    expect(getToken).toHaveBeenCalledTimes(1)
    expect(res.status).toBe('unauthorized')
    expect(res.message).toMatch(/sign in again/i)
  })
})
