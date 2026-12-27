import { getAccessToken } from './supabase.js'
import { validateBarcode } from './productParser.js'

/**
 * Fetch product nutrition/label data from `/api/check?code=<digits>` using the
 * signed-in Supabase Bearer JWT.
 */
export async function lookupProduct(
  rawCode,
  { fetchImpl = fetch, accessToken, getToken = getAccessToken } = {},
) {
  const code = validateBarcode(rawCode)
  if (!code) {
    return { status: 'invalid', code: '', message: 'Enter an 8 to 14 digit barcode.' }
  }

  const token = accessToken !== undefined ? accessToken : await getToken()
  if (!token) {
    return {
      status: 'unauthorized',
      code,
      message: 'Please sign in with your Forage account to scan barcodes.',
    }
  }

  try {
    const res = await fetchImpl(`/api/check?code=${encodeURIComponent(code)}`, {
      method: 'GET',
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
        message: 'Your session expired. Please sign in again.',
      }
    }
    if (res.status === 400) {
      return { status: 'invalid', code, message: 'Enter an 8 to 14 digit barcode.' }
    }
    if (res.status === 404) {
      return { status: 'not_found', code, cacheStatus }
    }
    if (res.status === 429) {
      return {
        status: 'rate_limited',
        code,
        message: 'Too many lookups right now. Please wait a moment and try again.',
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
  } catch {
    return {
      status: 'error',
      code,
      message: 'Could not reach Forage Check. Check your connection and try again.',
    }
  }
}
