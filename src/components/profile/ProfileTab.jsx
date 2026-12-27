import { useEffect, useState } from 'react'
import { ArrowUpRight, Download, LogOut, Trash2 } from 'lucide-react'
import { signOut } from '../../lib/supabase'
import { FORAGE_FRIDGE_URL, FORAGE_HOME_URL, FORAGE_PRIVACY_URL, OPEN_FOOD_FACTS_URL } from '../../lib/constants'
import { useInstallPrompt } from '../../hooks/useInstallPrompt'

export default function ProfileTab({ user, historyCount = 0, onClearHistory, onError }) {
  const [signingOut, setSigningOut] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const { canInstall, installed, install } = useInstallPrompt()

  useEffect(() => {
    if (!confirmClear) return undefined
    const timer = setTimeout(() => setConfirmClear(false), 4_000)
    return () => clearTimeout(timer)
  }, [confirmClear])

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

  const handleClearClick = () => {
    if (historyCount === 0) return
    if (!confirmClear) {
      setConfirmClear(true)
      return
    }
    setConfirmClear(false)
    onClearHistory?.()
  }

  return (
    <div className="space-y-3.5 fade-in">
      <h1 className="text-[32px] pt-1" style={{ color: 'var(--ink)' }}>Profile</h1>

      <section className="hairline-card p-4 flex items-center gap-3.5">
        <span
          className="w-10 h-10 rounded-full grid place-items-center font-bold text-sm shrink-0"
          style={{ background: 'var(--butter)', color: 'var(--ink)', border: '1px solid var(--border)' }}
          aria-hidden="true"
        >
          {initial}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[15px] font-semibold truncate m-0" style={{ color: 'var(--ink)' }}>
            {user?.user_metadata?.full_name || 'Forage account'}
          </p>
          <p className="text-xs truncate m-0" style={{ color: 'var(--ink-muted)' }}>
            {email}
          </p>
        </div>
      </section>

      <section className="hairline-card overflow-hidden">
        <a
          href={FORAGE_FRIDGE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between px-4 py-3 hover:bg-[var(--bg)] transition-colors"
          style={{ color: 'var(--ink)' }}
        >
          <div>
            <p className="text-[15px] font-semibold m-0">Open Forage Fridge</p>
            <p className="text-xs m-0" style={{ color: 'var(--ink-muted)' }}>
              View synced items on forages.cv
            </p>
          </div>
          <ArrowUpRight size={16} style={{ color: 'var(--ink-muted)' }} />
        </a>

        <a
          href={FORAGE_HOME_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center justify-between px-4 py-3 border-t hover:bg-[var(--bg)] transition-colors"
          style={{ color: 'var(--ink)', borderColor: 'var(--border)' }}
        >
          <div>
            <p className="text-[15px] font-semibold m-0">Forage home</p>
            <p className="text-xs m-0" style={{ color: 'var(--ink-muted)' }}>
              forages.cv · Recipe &amp; fridge companion
            </p>
          </div>
          <ArrowUpRight size={16} style={{ color: 'var(--ink-muted)' }} />
        </a>

        {canInstall && (
          <button
            type="button"
            onClick={install}
            className="w-full flex items-center justify-between px-4 py-3 border-t text-left hover:bg-[var(--bg)] transition-colors cursor-pointer"
            style={{ color: 'var(--ink)', borderColor: 'var(--border)' }}
          >
            <div>
              <p className="text-[15px] font-semibold m-0">Install Forage Check</p>
              <p className="text-xs m-0" style={{ color: 'var(--ink-muted)' }}>
                Add to your home screen for one-tap scanning
              </p>
            </div>
            <Download size={16} style={{ color: 'var(--brand)' }} />
          </button>
        )}

        {installed && (
          <div
            className="px-4 py-2.5 border-t text-xs"
            style={{ color: 'var(--ink-muted)', borderColor: 'var(--border)' }}
          >
            Installed as an app on this device.
          </div>
        )}

        <button
          type="button"
          onClick={handleClearClick}
          disabled={historyCount === 0}
          className="w-full flex items-center justify-between px-4 py-3 border-t text-left hover:bg-[var(--bg)] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent"
          style={{
            color: confirmClear ? 'var(--danger)' : 'var(--ink)',
            borderColor: 'var(--border)',
          }}
        >
          <div>
            <p className="text-sm font-medium m-0">
              {confirmClear ? 'Tap again to clear history' : 'Clear local scan history'}
            </p>
            <p className="text-xs m-0" style={{ color: confirmClear ? 'var(--danger)' : 'var(--ink-muted)' }}>
              {historyCount === 0
                ? 'No local scans saved'
                : confirmClear
                  ? `Removes ${historyCount} saved ${historyCount === 1 ? 'item' : 'items'} from this browser`
                  : `${historyCount} saved ${historyCount === 1 ? 'item' : 'items'} on this device`}
            </p>
          </div>
          <Trash2 size={15} style={{ color: confirmClear ? 'var(--danger)' : 'var(--ink-muted)' }} />
        </button>
      </section>

      <section className="hairline-card p-4 space-y-1.5">
        <h2 className="text-[17px]" style={{ color: 'var(--ink)' }}>About the data</h2>
        <p className="text-xs leading-relaxed m-0" style={{ color: 'var(--ink-muted)' }}>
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
          (ODbL). Informational only—always check the physical package for allergies and dietary needs. No ads or trackers.{' '}
          <a
            href={FORAGE_PRIVACY_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2"
            style={{ color: 'var(--ink)' }}
          >
            Privacy
          </a>
        </p>
      </section>

      <div className="pt-0.5 flex justify-center">
        <button
          type="button"
          onClick={handleSignOut}
          disabled={signingOut}
          className="h-10 px-5 rounded-[10px] border font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-[var(--danger-tint)] transition-colors cursor-pointer disabled:opacity-60"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--danger)' }}
        >
          <LogOut size={15} />
          {signingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </div>
  )
}
