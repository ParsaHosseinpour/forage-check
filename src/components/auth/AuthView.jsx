import { useState } from 'react'
import { ArrowUpRight, Eye, EyeOff } from 'lucide-react'
import {
  signIn,
  signUp,
  signInWithGoogle,
  requestPasswordReset,
  resendConfirmationEmail,
} from '../../lib/supabase'
import { FORAGE_HOME_URL, FORAGE_PRIVACY_URL } from '../../lib/constants'
import BrandWordmark from '../ui/BrandMark'
import TurnstileWidget from './TurnstileWidget'

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z" />
    </svg>
  )
}

export default function AuthView() {
  const [mode, setMode] = useState('signin') // signin | signup | forgot
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [showResend, setShowResend] = useState(false)
  // Cloudflare Turnstile (active when VITE_TURNSTILE_SITE_KEY is configured)
  const turnstileSiteKey = (import.meta.env.VITE_TURNSTILE_SITE_KEY || '').trim()
  const [captchaToken, setCaptchaToken] = useState('')
  const [captchaReset, setCaptchaReset] = useState(0)

  const formatAuthError = (err) => {
    const msg = err?.message || 'Could not complete sign in. Please try again.'
    if (err?.status === 429 || /rate limit|too many requests|for security purposes/i.test(msg)) {
      return 'Too many attempts — please wait a minute before trying again.'
    }
    if (/captcha/i.test(msg)) {
      return 'Security check failed or expired — please complete the check and try again.'
    }
    return msg
  }

  const switchMode = (nextMode) => {
    setMode(nextMode)
    setError('')
    setNotice('')
    setShowResend(false)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (turnstileSiteKey && !captchaToken) {
      setError('Please complete the security check first.')
      return
    }
    setError('')
    setNotice('')
    setShowResend(false)
    setLoading(true)

    try {
      if (mode === 'signup') {
        const { error: err } = await signUp(email.trim(), password, captchaToken || undefined)
        if (err) throw err
        setNotice('Check your email to confirm your account, then sign in.')
      } else if (mode === 'forgot') {
        const { error: err } = await requestPasswordReset(email.trim(), captchaToken || undefined)
        if (err) throw err
        setNotice('Check your email for a password reset link.')
      } else {
        const { error: err } = await signIn(email.trim(), password, captchaToken || undefined)
        if (err) throw err
      }
    } catch (err) {
      const msg = err?.message || 'Could not complete sign in. Please try again.'
      setError(formatAuthError(err))
      if (mode === 'signin' && /email not confirmed/i.test(msg)) {
        setShowResend(true)
      }
    } finally {
      if (turnstileSiteKey) setCaptchaReset((n) => n + 1)
      setLoading(false)
    }
  }

  const handleGoogle = async () => {
    setError('')
    setNotice('')
    setGoogleLoading(true)
    try {
      const { error: err } = await signInWithGoogle()
      if (err) throw err
    } catch (err) {
      setError(err?.message || 'Could not start Google sign-in.')
      setGoogleLoading(false)
    }
  }

  const handleResend = async () => {
    if (turnstileSiteKey && !captchaToken) {
      setError('Please complete the security check first.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const { error: err } = await resendConfirmationEmail(email.trim(), captchaToken || undefined)
      if (err) throw err
      setNotice('Confirmation email sent.')
      setShowResend(false)
    } catch (err) {
      setError(formatAuthError(err))
    } finally {
      if (turnstileSiteKey) setCaptchaReset((n) => n + 1)
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--bg)' }}>
      <header className="border-b" style={{ borderColor: 'var(--border)', background: 'var(--bg)' }}>
        <div className="max-w-md mx-auto px-5 h-14 flex items-center justify-between">
          <BrandWordmark size={26} />
          <a
            href={FORAGE_HOME_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-sm font-medium hover:underline underline-offset-4"
            style={{ color: 'var(--ink-muted)' }}
          >
            forages.cv
            <ArrowUpRight size={14} aria-hidden="true" />
          </a>
        </div>
      </header>

      <main className="flex-1 flex flex-col justify-center px-5 py-8 max-w-md w-full mx-auto">
        <div className="mb-6 space-y-2">
          <h1 className="text-[32px]" style={{ color: 'var(--ink)' }}>
            {mode === 'signin' && 'Read labels in one glance.'}
            {mode === 'signup' && 'Create your Forage account'}
            {mode === 'forgot' && 'Reset your password'}
          </h1>
          <p className="text-[15px] leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
            {mode === 'signin' &&
              'Sign in with your Forage account to scan barcodes for Nutri-Score, NOVA, and factual label flags—then add items straight to your fridge.'}
            {mode === 'signup' &&
              'One account works across both Forage and Forage Check. Free and ad-free.'}
            {mode === 'forgot' &&
              'Enter the email on your Forage account and we will send a reset link.'}
          </p>
        </div>

        <div className="hairline-card p-5 space-y-4">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="auth-email" className="block text-sm font-semibold mb-1.5" style={{ color: 'var(--ink)' }}>
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-[10px] border text-[15px] outline-none focus:border-[var(--ink)] transition-colors"
                style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--ink)' }}
              />
            </div>

            {mode !== 'forgot' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="auth-password" className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                    Password
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => switchMode('forgot')}
                      className="text-xs font-medium hover:underline underline-offset-2 cursor-pointer"
                      style={{ color: 'var(--ink-muted)' }}
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 pr-11 rounded-[10px] border text-[15px] outline-none focus:border-[var(--ink)] transition-colors"
                    style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-1 top-1/2 -translate-y-1/2 w-9 h-9 grid place-items-center rounded-[8px] cursor-pointer"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>
            )}

            {error && (
              <p
                role="alert"
                className="text-sm px-3.5 py-2.5 rounded-[10px] border m-0"
                style={{ background: 'var(--danger-tint)', borderColor: 'var(--danger-soft)', color: 'var(--danger)' }}
              >
                {error}
              </p>
            )}

            {showResend && (
              <button
                type="button"
                onClick={handleResend}
                disabled={loading}
                className="w-full text-sm font-semibold py-2 rounded-[10px] cursor-pointer"
                style={{ background: 'var(--brand-tint)', color: 'var(--brand)' }}
              >
                Resend confirmation email
              </button>
            )}

            {notice && (
              <p
                role="status"
                className="text-sm px-3.5 py-2.5 rounded-[10px] border m-0"
                style={{ background: 'var(--brand-tint)', borderColor: 'var(--brand-soft)', color: 'var(--brand)' }}
              >
                {notice}
              </p>
            )}

            {turnstileSiteKey && (
              <TurnstileWidget
                siteKey={turnstileSiteKey}
                resetKey={captchaReset}
                onVerify={setCaptchaToken}
              />
            )}

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="w-full h-11 rounded-[10px] font-semibold text-[15px] text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              style={{ background: 'var(--brand)' }}
            >
              {loading && <span className="spinner" />}
              {mode === 'signin' && 'Sign in'}
              {mode === 'signup' && 'Create account'}
              {mode === 'forgot' && 'Send reset link'}
            </button>
          </form>

          {mode !== 'forgot' && (
            <>
              <div className="flex items-center gap-3" aria-hidden="true">
                <span className="flex-1 h-px" style={{ background: 'var(--border)' }} />
                <span className="text-xs font-medium uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
                  or
                </span>
                <span className="flex-1 h-px" style={{ background: 'var(--border)' }} />
              </div>

              <button
                type="button"
                onClick={handleGoogle}
                disabled={loading || googleLoading}
                className="w-full h-11 rounded-[10px] border font-semibold text-[15px] inline-flex items-center justify-center gap-2.5 transition-colors hover:bg-[var(--bg-sunk)] cursor-pointer disabled:opacity-60"
                style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
              >
                {googleLoading ? <span className="spinner" /> : <GoogleIcon />}
                Continue with Google
              </button>
            </>
          )}
        </div>

        <div className="mt-5 flex items-center justify-between text-sm" style={{ color: 'var(--ink-muted)' }}>
          {mode === 'forgot' ? (
            <button
              type="button"
              onClick={() => switchMode('signin')}
              className="font-semibold cursor-pointer"
              style={{ color: 'var(--brand)' }}
            >
              Back to sign in
            </button>
          ) : (
            <button
              type="button"
              onClick={() => switchMode(mode === 'signin' ? 'signup' : 'signin')}
              className="cursor-pointer"
            >
              {mode === 'signin' ? (
                <>New here? <span className="font-semibold" style={{ color: 'var(--brand)' }}>Create account</span></>
              ) : (
                <>Have a Forage account? <span className="font-semibold" style={{ color: 'var(--brand)' }}>Sign in</span></>
              )}
            </button>
          )}
          <a
            href={FORAGE_PRIVACY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:underline underline-offset-2"
          >
            Privacy
          </a>
        </div>

        <p className="mt-8 text-xs leading-relaxed" style={{ color: 'var(--ink-muted)' }}>
          Community label data via Open Food Facts (ODbL). Informational only—always check the physical package for allergies and dietary needs.
        </p>
      </main>
    </div>
  )
}
