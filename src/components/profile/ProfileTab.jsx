import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, ChevronDown, Download, LogOut, Trash2 } from 'lucide-react'
import { signOut } from '../../lib/supabase'
import {
  FORAGE_FRIDGE_URL,
  FORAGE_HOME_URL,
  FORAGE_PRIVACY_URL,
  OPEN_FOOD_FACTS_URL,
  SOURCE_CODE_URL,
} from '../../lib/constants'
import { useInstallPrompt } from '../../hooks/useInstallPrompt'
import { computeScanStats } from '../../lib/scanStats'
import { SCALE_INFO } from '../../lib/scaleInfo'
import PageBand from '../layout/PageBand'
import Button from '../ui/Button'

const FLAG_DOT_COLORS = {
  good: '#1E6B3E',
  moderate: '#F28A1E',
  warn: '#D8321F',
  neutral: '#6B6256',
}

export default function ProfileTab({ user, entries = [], onClearHistory, onError }) {
  const [signingOut, setSigningOut] = useState(false)
  const [confirmClear, setConfirmClear] = useState(false)
  const [openScale, setOpenScale] = useState(null) // null | 'nutriscore' | 'nova'
  const { canInstall, installed, isIos, install } = useInstallPrompt()

  const historyCount = entries.length
  const stats = useMemo(() => computeScanStats(entries), [entries])

  useEffect(() => {
    if (!confirmClear) return undefined
    const timer = setTimeout(() => setConfirmClear(false), 4_000)
    return () => clearTimeout(timer)
  }, [confirmClear])

  const email = user?.email || ''
  const displayName = user?.user_metadata?.full_name || 'Forage account'

  const handleSignOut = async () => {
    setSigningOut(true)
    try {
      const { error } = await signOut()
      if (error) {
        onError?.(error.message || 'Could not sign out.')
      }
    } catch (err) {
      onError?.(err?.message || 'Could not sign out.')
    } finally {
      setSigningOut(false)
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
        actions={
          canInstall ? (
            <Button type="button" variant="primary" size="sm" onClick={install}>
              <Download size={15} strokeWidth={2.2} />
              Install app
            </Button>
          ) : null
        }
      />

      <div className="max-w-lg mx-auto px-4 pt-4 space-y-6">
        {isIos && !installed && (
          <p
            className="text-xs font-medium py-2.5 px-3 rounded-[10px] border m-0"
            style={{ background: 'var(--butter-tint)', borderColor: 'var(--border)', color: 'var(--ink)' }}
          >
            On iPhone/iPad: tap Share → Add to Home Screen.
          </p>
        )}

        {/* Privacy-first local stats for items actually added to Forage */}
        <section aria-label="Added to Forage stats" className="space-y-3">
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-[20px]" style={{ color: 'var(--ink)' }}>Added to Forage</h2>
          </div>

          {stats.total === 0 ? (
            <p className="text-sm m-0 pb-3 border-b" style={{ color: 'var(--ink-muted)', borderColor: 'var(--border)' }}>
              Tap Add to Forage on items you buy to track their Nutri-Score, NOVA, and label flags here.
            </p>
          ) : (
            <div className="space-y-4 pb-4 border-b" style={{ borderColor: 'var(--border)' }}>
              {/* KPI row */}
              <dl className="grid grid-cols-2 gap-2 m-0">
                <div className="py-2 pr-3 border-r" style={{ borderColor: 'var(--border)' }}>
                  <dt className="text-[11px] font-semibold" style={{ color: 'var(--ink-muted)' }}>Items added</dt>
                  <dd className="text-[24px] leading-tight m-0 mt-0.5 tabular-nums" style={{ fontFamily: 'var(--font-display)', color: 'var(--brand)' }}>
                    {stats.total}
                  </dd>
                </div>
                <div className="py-2 pl-3">
                  <dt className="text-[11px] font-semibold" style={{ color: 'var(--ink-muted)' }}>This month</dt>
                  <dd className="text-[24px] leading-tight m-0 mt-0.5 tabular-nums" style={{ fontFamily: 'var(--font-display)', color: 'var(--ink)' }}>
                    {stats.thisMonth}
                  </dd>
                </div>
              </dl>

              {/* Nutri-Score distribution bar */}
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
                    Nutri-Score
                  </span>
                  <span className="text-xs" style={{ color: 'var(--ink-muted)' }}>
                    {stats.nutriscore.ratedTotal} rated
                  </span>
                </div>
                {stats.nutriscore.ratedTotal > 0 ? (
                  <>
                    <div
                      className="flex w-full h-3.5 rounded-full overflow-hidden border-[1.5px]"
                      style={{ borderColor: 'var(--ink)', background: 'var(--bg-sunk)' }}
                      role="img"
                      aria-label={stats.nutriscore.segments.map((s) => `${s.label}: ${s.count}`).join(', ')}
                    >
                      {stats.nutriscore.segments.map((seg) =>
                        seg.count > 0 ? (
                          <span
                            key={seg.grade}
                            style={{ width: `${seg.pct}%`, background: seg.color }}
                            title={`${seg.label}: ${seg.count}`}
                          />
                        ) : null,
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2 text-xs tabular-nums pt-0.5">
                      {stats.nutriscore.segments.map((seg) => (
                        <span key={seg.grade} className="inline-flex items-center gap-1" style={{ color: seg.count > 0 ? 'var(--ink)' : 'var(--ink-muted)' }}>
                          <span
                            className="w-2.5 h-2.5 rounded-[3px] inline-block"
                            style={{ background: seg.color, opacity: seg.count > 0 ? 1 : 0.35 }}
                            aria-hidden="true"
                          />
                          <strong className="font-bold">{seg.label}</strong> {seg.count}
                        </span>
                      ))}
                    </div>
                  </>
                ) : (
                  <p className="text-xs m-0" style={{ color: 'var(--ink-muted)' }}>No Nutri-Score ratings yet.</p>
                )}
              </div>

              {/* NOVA counts */}
              <div className="space-y-1.5">
                <span className="block text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--ink-muted)' }}>
                  NOVA groups
                </span>
                <div className="grid grid-cols-4 gap-1.5">
                  {[1, 2, 3, 4].map((g) => (
                    <div
                      key={g}
                      className="rounded-[10px] border py-1.5 px-2 text-center"
                      style={{
                        background: stats.nova.counts[g] > 0 ? 'var(--surface)' : 'var(--bg-sunk)',
                        borderColor: stats.nova.counts[g] > 0 ? 'var(--ink)' : 'var(--border)',
                      }}
                    >
                      <span className="block text-[10px] font-bold uppercase" style={{ color: 'var(--ink-muted)' }}>
                        NOVA {g}
                      </span>
                      <span className="block text-sm font-bold tabular-nums" style={{ color: 'var(--ink)' }}>
                        {stats.nova.counts[g]}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Top recurring flags */}
              {stats.topFlags.length > 0 && (
                <div className="space-y-1">
                  <span className="block text-xs font-bold uppercase tracking-wider pb-0.5" style={{ color: 'var(--ink-muted)' }}>
                    Recurring flags
                  </span>
                  <ul className="list-none p-0 m-0 border-t" style={{ borderColor: 'var(--border)' }}>
                    {stats.topFlags.map((flag) => (
                      <li
                        key={flag.id}
                        className="flex items-center justify-between py-2 border-b text-sm"
                        style={{ borderColor: 'var(--border)' }}
                      >
                        <span className="inline-flex items-center gap-2 font-medium" style={{ color: 'var(--ink)' }}>
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ background: FLAG_DOT_COLORS[flag.tone] ?? FLAG_DOT_COLORS.neutral }}
                            aria-hidden="true"
                          />
                          {flag.label}
                        </span>
                        <span className="font-bold tabular-nums text-xs" style={{ color: 'var(--ink-muted)' }}>
                          {flag.count}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          <p className="text-[11px] m-0" style={{ color: 'var(--ink-muted)' }}>
            Calculated locally from items you add to Forage — never sent to a server.
          </p>
        </section>

        {/* How labels work — closed by default */}
        <section aria-label="How labels work" className="space-y-2">
          <h2 className="text-[20px]" style={{ color: 'var(--ink)' }}>How labels work</h2>
          <div className="border-t border-b" style={{ borderColor: 'var(--border)' }}>
            {['nutriscore', 'nova'].map((key, idx) => {
              const info = SCALE_INFO[key]
              const isOpen = openScale === key
              return (
                <div
                  key={key}
                  className={idx === 0 ? 'border-b' : ''}
                  style={{ borderColor: 'var(--border)' }}
                >
                  <button
                    type="button"
                    onClick={() => setOpenScale((cur) => (cur === key ? null : key))}
                    aria-expanded={isOpen}
                    aria-controls={`profile-scale-${key}`}
                    className="w-full flex items-center justify-between py-3 px-1 text-left cursor-pointer"
                  >
                    <span className="text-[15px] font-semibold" style={{ color: 'var(--ink)' }}>
                      {info.title}
                    </span>
                    <ChevronDown
                      size={16}
                      aria-hidden="true"
                      style={{
                        color: 'var(--ink)',
                        transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                        transition: 'transform 0.15s ease',
                      }}
                    />
                  </button>
                  {isOpen && (
                    <div id={`profile-scale-${key}`} className="px-1 pb-3.5 space-y-2.5 fade-in">
                      <p className="text-[13px] leading-relaxed m-0" style={{ color: 'var(--ink-muted)' }}>
                        {info.description}
                      </p>
                      <ul className="list-none p-0 m-0 space-y-1.5">
                        {info.legend.map((item) => (
                          <li key={item.key} className="flex items-center gap-2 text-xs">
                            <span
                              className="w-5 h-5 rounded-[5px] grid place-items-center text-[10px] font-bold shrink-0 border-[1.5px]"
                              style={{ background: item.bg, color: item.fg, borderColor: 'var(--ink)' }}
                            >
                              {item.badge}
                            </span>
                            <span className="font-medium" style={{ color: 'var(--ink)' }}>
                              {item.label}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </section>

        {/* Clean open links directly on #FAFAF7 paper */}
        <section aria-label="Account links" className="border-t" style={{ borderColor: 'var(--border)' }}>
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
            {' · '}
            <a
              href={SOURCE_CODE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold underline underline-offset-2"
              style={{ color: 'var(--ink)' }}
            >
              Source code (AGPL-3.0)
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
