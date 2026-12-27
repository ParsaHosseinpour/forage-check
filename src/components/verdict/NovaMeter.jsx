import { useEffect, useState } from 'react'
import { Info } from 'lucide-react'

const BARS = [
  { group: 1, height: 18, color: '#1E6B3E' },
  { group: 2, height: 28, color: '#FFD23F' },
  { group: 3, height: 38, color: '#F28A1E' },
  { group: 4, height: 48, color: '#D8321F' },
]

const START_DELAY_MS = 250
const STAGGER_MS = 130

function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Compact 4-bar ascending NOVA processing meter with staggered green→red fill
 * and reduced-motion support. Mount with `key={code}` so switching products replays cleanly.
 */
export default function NovaMeter({ nova, onInfo }) {
  const targetGroup = nova?.group ?? 0
  const isRated = targetGroup >= 1 && targetGroup <= 4
  const reduced = prefersReducedMotion()

  const [filledUpTo, setFilledUpTo] = useState(() => (reduced && isRated ? targetGroup : 0))
  const [settled, setSettled] = useState(() => reduced || !isRated)

  useEffect(() => {
    if (!isRated || reduced) return undefined
    const timers = []

    for (let step = 1; step <= targetGroup; step++) {
      timers.push(
        setTimeout(() => {
          setFilledUpTo(step)
          if (step === targetGroup) {
            timers.push(setTimeout(() => setSettled(true), 180))
          }
        }, START_DELAY_MS + (step - 1) * STAGGER_MS),
      )
    }

    return () => {
      for (const id of timers) clearTimeout(id)
    }
  }, [isRated, reduced, targetGroup])

  const ariaLabel = isRated
    ? `NOVA ${targetGroup}: ${nova.name}. Tap to learn how NOVA works.`
    : 'NOVA processing group unavailable. Tap to learn how NOVA works.'

  return (
    <button
      type="button"
      onClick={onInfo}
      aria-label={ariaLabel}
      className="group flex flex-col items-center text-center bg-transparent border-0 p-0 cursor-pointer focus-visible:rounded-[10px]"
    >
      <span
        className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider mb-2"
        style={{ color: 'var(--ink-muted)' }}
      >
        NOVA
        <Info size={12} strokeWidth={2.2} aria-hidden="true" className="opacity-70 group-hover:opacity-100" />
      </span>

      <div className="flex items-end gap-[5px] h-[50px]" aria-hidden="true">
        {BARS.map((bar) => {
          const isFilled = isRated && bar.group <= filledUpTo
          const isActive = isRated && settled && bar.group === targetGroup
          return (
            <div key={bar.group} className="flex flex-col items-center gap-1">
              <span
                className="block w-[18px] rounded-t-[6px] rounded-b-[3px]"
                style={{
                  height: bar.height,
                  backgroundColor: isFilled ? bar.color : '#EFEDE4',
                  opacity: !isFilled ? 1 : isActive ? 1 : 0.72,
                  borderWidth: isActive ? 2 : 1.5,
                  borderStyle: 'solid',
                  borderColor: isFilled ? '#2B2118' : 'rgba(43, 33, 24, 0.35)',
                  boxShadow: isActive ? '0 2px 0 #2B2118' : 'none',
                  transition: reduced
                    ? 'none'
                    : 'background-color 200ms ease, opacity 200ms ease, border-color 180ms ease',
                }}
              />
            </div>
          )
        })}
      </div>

      <div className="flex items-center gap-[5px] mt-1" aria-hidden="true">
        {BARS.map((bar) => {
          const isActive = isRated && bar.group === targetGroup && filledUpTo >= targetGroup
          return (
            <span
              key={bar.group}
              className="w-[18px] text-center text-[10px] leading-none tabular-nums"
              style={{
                color: isActive ? 'var(--ink)' : 'var(--ink-muted)',
                fontWeight: isActive ? 800 : 600,
              }}
            >
              {bar.group}
            </span>
          )
        })}
      </div>

      <span
        className="text-[11px] font-semibold leading-tight mt-1.5 max-w-[110px]"
        style={{ color: isRated ? 'var(--ink)' : 'var(--ink-muted)' }}
      >
        {nova?.name || 'Unavailable'}
      </span>
    </button>
  )
}
