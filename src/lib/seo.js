export const SITE_ORIGIN = 'https://check.forages.cv'

/** Normalize a pathname for canonical URLs (keep "/" as "/", strip trailing slashes elsewhere). */
export function normalizeCanonicalPath(pathname) {
  const raw = String(pathname || '/').split('?')[0].split('#')[0] || '/'
  if (raw === '/' || /^\/+$/.test(raw)) return '/'
  const cleaned = raw.replace(/\/+$/, '')
  return cleaned.startsWith('/') ? cleaned : `/${cleaned}`
}

/**
 * Only the root path ("/") is a public indexable page in Forage Check.
 * Any non-root SPA fallback path returns null so it receives `noindex, nofollow`
 * and never emits a duplicate canonical pointing at "/".
 */
export function getPublicCanonicalPath(pathname) {
  const path = normalizeCanonicalPath(pathname)
  return path === '/' ? '/' : null
}

function upsertHeadMeta(selector, attrs, valueAttr, value) {
  let el = document.head.querySelector(selector)
  if (!el) {
    el = document.createElement('meta')
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v)
    document.head.appendChild(el)
  }
  el.setAttribute(valueAttr, value)
}

function upsertCanonicalLink(href) {
  let el = document.head.querySelector('link[rel="canonical"]')
  if (!el) {
    el = document.createElement('link')
    el.setAttribute('rel', 'canonical')
    document.head.appendChild(el)
  }
  el.setAttribute('href', href)
}

/**
 * Dynamically manage `<link rel="canonical">`, `<meta property="og:url">`,
 * and `<meta name="robots">` to prevent Search Console duplicate-canonical issues
 * across catch-all SPA fallback routes (matching Forage's `src/lib/seo.js`).
 */
export function applyRouteSeo(pathname) {
  if (typeof document === 'undefined' || !document.head) return

  const canonicalPath = getPublicCanonicalPath(pathname)
  if (canonicalPath) {
    const url = `${SITE_ORIGIN}${canonicalPath}`
    upsertCanonicalLink(url)
    upsertHeadMeta('meta[property="og:url"]', { property: 'og:url' }, 'content', url)
    document.head.querySelector('meta[name="robots"]')?.remove()
    return
  }

  document.head.querySelector('link[rel="canonical"]')?.remove()
  document.head.querySelector('meta[property="og:url"]')?.remove()
  upsertHeadMeta('meta[name="robots"]', { name: 'robots' }, 'content', 'noindex, nofollow')
}
