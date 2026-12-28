import { beforeEach, describe, expect, it } from 'vitest'
import { applyRouteSeo, getPublicCanonicalPath, normalizeCanonicalPath } from './seo.js'

describe('seo', () => {
  beforeEach(() => {
    document.head.innerHTML = ''
  })

  it('normalizes paths by stripping query strings, hashes, and trailing slashes', () => {
    expect(normalizeCanonicalPath('/')).toBe('/')
    expect(normalizeCanonicalPath('///')).toBe('/')
    expect(normalizeCanonicalPath('/?code=abc#access_token=xyz')).toBe('/')
    expect(normalizeCanonicalPath('/history/')).toBe('/history')
    expect(normalizeCanonicalPath('profile')).toBe('/profile')
  })

  it('treats only "/" as publicly canonicalizable', () => {
    expect(getPublicCanonicalPath('/')).toBe('/')
    expect(getPublicCanonicalPath('/?code=oauth-callback')).toBe('/')
    expect(getPublicCanonicalPath('/history')).toBeNull()
    expect(getPublicCanonicalPath('/profile')).toBeNull()
    expect(getPublicCanonicalPath('/index.html')).toBeNull()
    expect(getPublicCanonicalPath('/nonexistent')).toBeNull()
  })

  it('sets canonical + og:url on "/" and clears any prior robots meta tag', () => {
    applyRouteSeo('/history')
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow')
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull()

    applyRouteSeo('/?code=abc')
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://check.forages.cv/')
    expect(document.head.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe('https://check.forages.cv/')
    expect(document.head.querySelector('meta[name="robots"]')).toBeNull()
  })

  it('removes canonical + og:url and sets noindex, nofollow on non-root SPA fallback routes', () => {
    applyRouteSeo('/')
    applyRouteSeo('/unknown-route/')
    expect(document.head.querySelector('link[rel="canonical"]')).toBeNull()
    expect(document.head.querySelector('meta[property="og:url"]')).toBeNull()
    expect(document.head.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow')
  })
})
