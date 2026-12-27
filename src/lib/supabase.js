import { createClient } from '@supabase/supabase-js'
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './supabaseConfig'

export const supabase = createClient(
  SUPABASE_URL || 'http://localhost',
  SUPABASE_ANON_KEY || 'not-configured',
)

export const signIn = (email, password) =>
  supabase.auth.signInWithPassword({ email, password })

export const signUp = (email, password) =>
  supabase.auth.signUp({ email, password })

export const signInWithGoogle = () =>
  supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${window.location.origin}/`,
    },
  })

// Scope sign-out locally so signing out of Forage Check never revokes Forage
// or OAuth 2.1 MCP grants sharing the same Supabase Auth account.
export const signOut = () => supabase.auth.signOut({ scope: 'local' })

export const requestPasswordReset = (email) =>
  supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/`,
  })

export const resendConfirmationEmail = (email) =>
  supabase.auth.resend({
    type: 'signup',
    email,
    options: {
      emailRedirectTo: `${window.location.origin}/`,
    },
  })

export const getAccessToken = async () => {
  const { data } = await supabase.auth.getSession()
  return data?.session?.access_token || ''
}

/**
 * Insert directly into Forage's shared `public.fridge_items` table under the
 * signed-in user's RLS policy (`auth.uid() = user_id`).
 */
export const insertFridgeItem = (payload) =>
  supabase
    .from('fridge_items')
    .insert([payload])
    .select('id, name, quantity, unit, category, expires_on, created_at')
    .single()
