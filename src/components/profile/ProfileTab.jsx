import { useEffect, useState } from 'react'
import { ArrowUpRight, Download, LogOut, Trash2 } from 'lucide-react'
import { signOut } from '../../lib/supabase'
import { FORAGE_FRIDGE_URL, FORAGE_HOME_URL, FORAGE_PRIVACY_URL, OPEN_FOOD_FACTS_URL } from '../../lib/constants'
import { useInstallPrompt } from '../../hooks/useInstallPrompt'
import PageBand from '../layout/PageBand'
import Button from '../ui/Button'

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
  const displayName = user?.user_metadata?.full_name || 'Forage account'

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
    <div className="fade-in">
      <PageBand
        bg="#FFD23F"
        ink="#2B2118"
        title="Profile"
        subtitle={email || displayName}
      />

      <div className="max-w-lg mx-auto px-4 pt-4 space-y-6">
        {/* Clean open list directly on #FAFAF7 paper */}
        <section aria-label="Account links">
          <a
            href={FORAGE_FRIDGE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between py-3.5 border-b hover:bg-[var(--bg-sunk)]/50 transition-colors px-1"
            style={{ color: 'var(--ink)', borderColor: 'var(--border)' }}
          >
            <div>
              <p className="text-[15px] font-semibold m-0">Open Forage Fridge</p>
              <p className="text-xs m-0" style={{ color: 'var(--ink-muted)' }}>
                View synced items on forages.cv
              </p>
            </div>
            <ArrowUpRight size={17} style={{ color: 'var(--ink)' }} />
          </a>

          <a
            href={FORAGE_HOME_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between py-3.5 border-b hover:bg-[var(--bg-sunk)]/50 transition-colors px-1"
            style={{ color: 'var(--ink)', borderColor: 'var(--border)' }}
          >
            <div>
              <p className="text-[15px] font-semibold m-0">Forage home</p>
              <p className="text-xs m-0" style={{ color: 'var(--ink-muted)' }}>
                forages.cv · Recipe &amp; fridge companion
              </p>
            </div>
            <ArrowUpRight size={17} style={{ color: 'var(--ink)' }} />
          </a>

          {canInstall && (
            <button
              type="button"
              onClick={install}
              className="w-full flex items-center justify-between py-3.5 border-b text-left hover:bg-[var(--bg-sunk)]/50 transition-colors px-1 cursor-pointer"
              style={{ color: 'var(--ink)', borderColor: 'var(--border)' }}
            >
              <div>
                <p className="text-[15px] font-semibold m-0">Install Forage Check</p>
                <p className="text-xs m-0" style={{ color: 'var(--ink-muted)' }}>
                  Add to home screen for one-tap scanning
                </p>
              </div>
              <Download size={17} style={{ color: 'var(--brand)' }} />
            </button>
          )}

          {installed && (
            <div
              className="py-3 border-b text-xs px-1"
              style={{ color: 'var(--ink-muted)', borderColor: 'var(--border)' }}
            >
              Installed as an app on this device.
            </div>
          )}

          <button
            type="button"
            onClick={handleClearClick}
            disabled={historyCount === 0}
            className="w-full flex items-center justify-between py-3.5 border-b text-left hover:bg-[var(--bg-sunk)]/50 transition-colors px-1 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent"
            style={{
              color: confirmClear ? 'var(--danger)' : 'var(--ink)',
              borderColor: 'var(--border)',
            }}
          >
            <div>
              <p className="text-[15px] font-semibold m-0">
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
            <Trash2 size={16} style={{ color: confirmClear ? 'var(--danger)' : 'var(--ink-muted)' }} />
          </button>
        </section>

        {/* Compact data & privacy note */}
        <section className="space-y-1.5 px-1">
          <h2 className="text-[20px]" style={{ color: 'var(--ink)' }}>About the data</h2>
          <p className="text-[13px] leading-relaxed m-0" style={{ color: 'var(--ink-muted)' }}>
            Community label data via{' '}
            <a
              href={OPEN_FOOD_FACTS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline underline-offset-2"
              style={{ color: 'var(--ink)' }}
            >
              Open Food Facts
            </a>{' '}
            (ODbL). Informational only—always check the physical package for allergies and dietary needs. No ads or trackers.{' '}
            <a
              href={FORAGE_PRIVACY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline underline-offset-2"
              style={{ color: 'var(--ink)' }}
            >
              Privacy
            </a>
          </p>
        </section>

        <div className="pt-1">
          <Button
            type="button"
            variant="danger"
            size="md"
            loading={signingOut}
            onClick={handleSignOut}
          >
            <LogOut size={15} strokeWidth={2.2} />
            {signingOut ? 'Signing out…' : 'Sign out'}
          </Button>
        </div>
      </div>
    </div>
  )
}
