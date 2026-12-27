import { useState } from 'react'
import { ArrowUpRight, Download, LogOut } from 'lucide-react'
import { signOut } from '../../lib/supabase'
import { FORAGE_FRIDGE_URL, FORAGE_HOME_URL, FORAGE_PRIVACY_URL, OPEN_FOOD_FACTS_URL } from '../../lib/constants'
import { useInstallPrompt } from '../../hooks/useInstallPrompt'

export default function ProfileTab({ user, onError }) {
  const [signingOut, setSigningOut] = useState(false)
  const { canInstall, installed, install } = useInstallPrompt()

  const email = user?.email || ''
  const initial = (user?.user_metadata?.full_name?.[0] || email[0] || 'F').toUpperCase()

  const handleSignOut = async () => {
    setSigningOut(true)
    const { error } = await signOut()
    if (error) {
      setSigningOut(false)
      onError?.(error.message || 'Could not sign out.')
    }
  }

  return (
    <div className="space-y-4 fade-in">
      <h1 className="text-[28px]" style={{ color: 'var(--ink)' }}>Profile</h1>

      <section className="hairline-card p-5 flex items-center gap-3.5">
        <span
          className="w-11 h-11 rounded-full grid place-items-center font-bold text-base shrink-0"
          style={{ background: 'var(--butter)', color: 'var(--ink)', border: '1px solid var(--border)' }}
          aria-hidden="true"
        >
          {initial}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold truncate m-0" style={{ color: 'var(--ink)' }}>
            {user?.user_metadata?.full_name || 'Forage account'}
          </p>
          <p className="text-sm truncate m-0" style={{ color: 'var(--ink-muted)' }}>
            {email}
          </p>
        </div>
      </section>

      <section className="hairline-card divide-y" style={{ borderColor: 'var(--border)' }}>
        <a
          href={FORAGE_FRIDGE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between px-5 py-3.5 hover:bg-[var(--bg)] transition-colors"
          style={{ color: 'var(--ink)' }}
        >
          <div>
            <p className="text-[15px] font-semibold m-0">Open Forage Fridge</p>
            <p className="text-xs m-0" style={{ color: 'var(--ink-muted)' }}>
              View items added from Forage Check on forages.cv
            </p>
          </div>
          <ArrowUpRight size={17} style={{ color: 'var(--ink-muted)' }} />
        </a>

        <a
          href={FORAGE_HOME_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between px-5 py-3.5 hover:bg-[var(--bg)] transition-colors"
          style={{ color: 'var(--ink)', borderColor: 'var(--border)' }}
        >
          <div>
            <p className="text-[15px] font-semibold m-0">Forage home</p>
            <p className="text-xs m-0" style={{ color: 'var(--ink-muted)' }}>
              forages.cv · Recipe &amp; fridge companion
            </p>
          </div>
          <ArrowUpRight size={17} style={{ color: 'var(--ink-muted)' }} />
        </a>

        {canInstall && (
          <button
            type="button"
            onClick={install}
            className="w-full flex items-center justify-between px-5 py-3.5 text-left hover:bg-[var(--bg)] transition-colors cursor-pointer"
            style={{ color: 'var(--ink)', borderColor: 'var(--border)' }}
          >
            <div>
              <p className="text-[15px] font-semibold m-0">Install Forage Check</p>
              <p className="text-xs m-0" style={{ color: 'var(--ink-muted)' }}>
                Add to your home screen for one-tap scanning
              </p>
            </div>
            <Download size={17} style={{ color: 'var(--brand)' }} />
          </button>
        )}

        {installed && (
          <div className="px-5 py-3 text-xs" style={{ color: 'var(--ink-muted)', borderColor: 'var(--border)' }}>
            Installed as an app on this device.
          </div>
        )}
      </section>

      <section className="hairline-card p-5 space-y-2">
        <h2 className="text-[18px]" style={{ color: 'var(--ink)' }}>About the data</h2>
        <p className="text-sm leading-relaxed m-0" style={{ color: 'var(--ink-muted)' }}>
          Community label data via{' '}
          <a
            href={OPEN_FOOD_FACTS_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2"
            style={{ color: 'var(--ink)' }}
          >
            Open Food Facts
          </a>{' '}
          (ODbL). Informational only—always check the physical package for allergies and dietary needs.
        </p>
        <p className="text-xs m-0 pt-1" style={{ color: 'var(--ink-muted)' }}>
          No ads, no trackers, no AI health verdicts. Scan history stays only in your browser.{' '}
          <a
            href={FORAGE_PRIVACY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2"
            style={{ color: 'var(--ink)' }}
          >
            Privacy policy
          </a>
        </p>
      </section>

      <button
        type="button"
        onClick={handleSignOut}
        disabled={signingOut}
        className="w-full h-11 rounded-[12px] border font-semibold text-[15px] inline-flex items-center justify-center gap-2 hover:bg-[var(--danger-tint)] transition-colors cursor-pointer disabled:opacity-60"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--danger)' }}
      >
        <LogOut size={16} />
        {signingOut ? 'Signing out…' : 'Sign out'}
      </button>
    </div>
  )
}
