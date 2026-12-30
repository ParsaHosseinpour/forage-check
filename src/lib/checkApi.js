import { getAccessToken } from './supabase.js'
import { validateBarcode } from './productParser.js'

function parseRetryAfterHeader(res) {
  const raw = String(res.headers?.get?.('retry-after') || '').trim()
  if (!raw) return null
  if (/^\d+$/.test(raw)) {
    const secs = Number(raw)
    return Number.isFinite(secs) && secs > 0 ? secs : null
  }
  const ms = Date.parse(raw)
  if (Number.isFinite(ms)) {
    const diff = Math.ceil((ms - Date.now()) / 1_000)
    return diff > 0 ? diff : null
  }
  return null
}

/**
 * Fetch product nutrition/label data from `/api/check?code=<digits>` using the
 * freshest signed-in Supabase Bearer JWT.
 */
export async function lookupProduct(
  rawCode,
  { fetchImpl = fetch, accessToken, getToken = getAccessToken, signal } = {},
) {
  const code = validateBarcode(rawCode)
  if (!code) {
    return { status: 'invalid', code: '', message: 'Enter an 8 to 14 digit barcode.' }
  }

  const token = accessToken !== undefined ? accessToken : await getToken()
  if (signal?.aborted) {
    return { status: 'aborted', code }
  }
  if (!token) {
    return {
      status: 'unauthorized',
      code,
      message: 'Your session expired. Please sign in again to look up barcodes.',
    }
  }

  try {
    const res = await fetchImpl(`/api/check?code=${encodeURIComponent(code)}`, {
      method: 'GET',
      signal,
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${token}`,
      },
    })

    const cacheStatus = res.headers?.get?.('x-forage-cache') || ''

    if (res.status === 401) {
      return {
        status: 'unauthorized',
        code,
        message: 'Your session expired. Please sign in again to continue.',
      }
    }
    if (res.status === 400) {
      return { status: 'invalid', code, message: 'Enter an 8 to 14 digit barcode.' }
    }
    if (res.status === 404) {
      return { status: 'not_found', code, cacheStatus }
    }
    if (res.status === 429) {
      const retryAfterSec = parseRetryAfterHeader(res)
      return {
        status: 'rate_limited',
        code,
        retryAfterSec,
        message: retryAfterSec
          ? `Too many lookups right now. Please wait ${retryAfterSec}s and try again.`
          : 'Too many lookups right now. Please wait a moment and try again.',
      }
    }
    if (!res.ok) {
      return {
        status: 'error',
        code,
        message: 'Product lookup is temporarily unavailable. Please try again.',
      }
    }

    const data = await res.json()
    if (!data?.found || !data?.product) {
      return { status: 'not_found', code, cacheStatus }
    }

    return {
      status: 'found',
      code,
      cacheStatus,
      product: data.product,
    }
  } catch (err) {
    if (err?.name === 'AbortError' || signal?.aborted) {
      return { status: 'aborted', code }
    }
    return {
      status: 'error',
      code,
      message: 'Could not reach Forage Check. Check your connection and try again.',
    }
  }
}
