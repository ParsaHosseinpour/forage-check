import { createClient } from '@supabase/supabase-js'

export function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '')
  const anonKey = (process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '').trim()
  return { url, anonKey, configured: Boolean(url && anonKey) }
}

export function getClientIp(req) {
  const realIp = String(req?.headers?.['x-real-ip'] || '').trim()
  if (realIp) return realIp
  const vercelFwd = String(req?.headers?.['x-vercel-forwarded-for'] || '').split(',')[0].trim()
  if (vercelFwd) return vercelFwd
  const xff = String(req?.headers?.['x-forwarded-for'] || '').split(',')[0].trim()
  if (xff) return xff
  return String(req?.socket?.remoteAddress || 'unknown').trim()
}

export function extractBearerToken(req) {
  const header = req?.headers?.authorization || req?.headers?.Authorization
  if (typeof header !== 'string') return null
  const match = header.match(/^Bearer\s+([^\s]+)$/i)
  if (!match) return null
  const token = match[1].trim()
  if (!token || token.length > 4096 || /[^\x21-\x7e]/.test(token)) return null
  return token
}

/**
 * Verifies a Supabase Auth Bearer JWT using the public anon key (never the
 * service-role key) so user authentication fails closed.
 */
export async function authenticateRequest(req, { createClientImpl = createClient, config } = {}) {
  const { url, anonKey, configured } = config ?? getSupabaseConfig()
  if (!configured) {
    return {
      ok: false,
      status: 500,
      error: 'server_misconfigured',
      message: 'Supabase URL or anon key is not configured on the server.',
    }
  }

  const token = extractBearerToken(req)
  if (!token) {
    return {
      ok: false,
      status: 401,
      error: 'missing_token',
      message: 'Missing Authorization: Bearer token.',
    }
  }

  const supabase = createClientImpl(url, anonKey, {
    global: {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })

  try {
    const { data, error } = await supabase.auth.getUser(token)
    if (error || !data?.user?.id) {
      return {
        ok: false,
        status: 401,
        error: 'invalid_token',
        message: 'Invalid or expired Bearer token.',
      }
    }
    return { ok: true, user: data.user, token }
  } catch {
    return {
      ok: false,
      status: 401,
      error: 'invalid_token',
      message: 'Could not verify Bearer token with Supabase Auth.',
    }
  }
}
