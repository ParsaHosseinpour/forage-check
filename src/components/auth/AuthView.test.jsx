import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import AuthView from './AuthView'

const signIn = vi.fn()
const signUp = vi.fn()
const signInWithGoogle = vi.fn()
const requestPasswordReset = vi.fn()
const resendConfirmationEmail = vi.fn()

vi.mock('../../lib/supabase', () => ({
  signIn: (...args) => signIn(...args),
  signUp: (...args) => signUp(...args),
  signInWithGoogle: (...args) => signInWithGoogle(...args),
  requestPasswordReset: (...args) => requestPasswordReset(...args),
  resendConfirmationEmail: (...args) => resendConfirmationEmail(...args),
}))

describe('AuthView Turnstile integration', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'test-site-key')
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllEnvs()
    delete window.turnstile
  })

  it('blocks email sign-in until Turnstile completes, passes token, resets on error, and leaves Google untouched', async () => {
    let verifyCallback
    const resetMock = vi.fn()
    const removeMock = vi.fn()
    window.turnstile = {
      render: vi.fn((_el, opts) => {
        verifyCallback = opts.callback
        return 'widget-1'
      }),
      reset: resetMock,
      remove: removeMock,
    }

    signIn.mockResolvedValueOnce({ error: { message: 'captcha protection: request disallowed' } })
    signInWithGoogle.mockResolvedValueOnce({ error: null })
    requestPasswordReset.mockResolvedValueOnce({ error: null })

    const user = userEvent.setup()
    render(<AuthView />)

    await waitFor(() => expect(window.turnstile.render).toHaveBeenCalledTimes(1))

    await user.type(screen.getByLabelText(/email/i), 'cook@forages.cv')
    await user.type(screen.getByLabelText(/^password$/i), 'secret123')
    await user.click(screen.getByRole('button', { name: /^sign in$/i }))

    expect(signIn).not.toHaveBeenCalled()
    expect(screen.getByRole('alert')).toHaveTextContent(/complete the security check/i)

    // Complete Turnstile challenge and submit sign-in
    verifyCallback('tok-signin-1')
    await user.click(screen.getByRole('button', { name: /^sign in$/i }))

    await waitFor(() => {
      expect(signIn).toHaveBeenCalledWith('cook@forages.cv', 'secret123', 'tok-signin-1')
    })
    expect(await screen.findByRole('alert')).toHaveTextContent(/security check failed or expired/i)
    expect(resetMock).toHaveBeenCalledWith('widget-1')

    // Password reset also uses captchaToken and resets
    await user.click(screen.getByRole('button', { name: /forgot password/i }))
    verifyCallback('tok-reset-2')
    await user.click(screen.getByRole('button', { name: /send reset link/i }))

    await waitFor(() => {
      expect(requestPasswordReset).toHaveBeenCalledWith('cook@forages.cv', 'tok-reset-2')
    })
    expect(resetMock).toHaveBeenCalledTimes(2)

    // Google OAuth remains untouched and requires no captcha token
    await user.click(screen.getByRole('button', { name: /back to sign in/i }))
    await user.click(screen.getByRole('button', { name: /continue with google/i }))
    await waitFor(() => expect(signInWithGoogle).toHaveBeenCalledWith())
  })
})
