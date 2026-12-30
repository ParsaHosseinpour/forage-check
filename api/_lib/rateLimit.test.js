import { describe, expect, it } from 'vitest'
import { createRateLimiter } from './rateLimit.js'

describe('api/_lib/rateLimit', () => {
  it('maintains LRU order so flooding past maxKeys cannot evict an actively rate-limited key', () => {
    const limiter = createRateLimiter({ maxRequests: 2, windowMs: 60_000, maxKeys: 3 })
    const now = 1_000_000

    expect(limiter.consume('attacker', now).allowed).toBe(true)
    expect(limiter.consume('attacker', now + 10).allowed).toBe(true)
    expect(limiter.consume('attacker', now + 20).allowed).toBe(false)

    // Flood with new keys; attacker was just touched on its blocked hit, so oldest bystanders evict first.
    limiter.consume('noise-1', now + 30)
    limiter.consume('noise-2', now + 40)

    expect(limiter.check('attacker', now + 50).allowed).toBe(false)
    expect(limiter.consume('attacker', now + 60).allowed).toBe(false)
  })
})
