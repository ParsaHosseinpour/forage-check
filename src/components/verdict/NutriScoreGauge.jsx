import { useEffect, useState } from 'react'
import { Info } from 'lucide-react'

const WEDGES = [
  { key: 'a', label: 'A', color: '#1E6B3E', text: '#FFFFFF', startDeg: 180, endDeg: 144, needleDeg: -72 },
  { key: 'b', label: 'B', color: '#6DA843', text: '#FFFFFF', startDeg: 144, endDeg: 108, needleDeg: -36 },
  { key: 'c', label: 'C', color: '#FFD23F', text: '#2B2118', startDeg: 108, endDeg: 72, needleDeg: 0 },
  { key: 'd', label: 'D', color: '#F28A1E', text: '#2B2118', startDeg: 72, endDeg: 36, needleDeg: 36 },
  { key: 'e', label: 'E', color: '#D8321F', text: '#FFFFFF', startDeg: 36, endDeg: 0, needleDeg: 72 },
]

const CX = 90
const CY = 82
const OUTER_R = 72
const INNER_R = 42
const LABEL_R = 57
const HOLD_MS = 200
const SWEEP_MS = 900
const EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'

function polarToCartesian(cx, cy, r, deg) {
  const rad = (deg * Math.PI) / 180
  return {
    x: Math.round((cx + r * Math.cos(rad)) * 100) / 100,
    y: Math.round((cy - r * Math.sin(rad)) * 100) / 100,
  }
}

function describeWedge(startDeg, endDeg) {
  const oStart = polarToCartesian(CX, CY, OUTER_R, startDeg)
  const oEnd = polarToCartesian(CX, CY, OUTER_R, endDeg)
  const iEnd = polarToCartesian(CX, CY, INNER_R, endDeg)
  const iStart = polarToCartesian(CX, CY, INNER_R, startDeg)
  return `M ${oStart.x} ${oStart.y} A ${OUTER_R} ${OUTER_R} 0 0 1 ${oEnd.x} ${oEnd.y} L ${iEnd.x} ${iEnd.y} A ${INNER_R} ${INNER_R} 0 0 0 ${iStart.x} ${iStart.y} Z`
}

// Solve cubic-bezier(0.22, 1, 0.36, 1) inverse so each wedge lights up as the needle crosses it.
function bezierCoord(t, p1, p2) {
  const mt = 1 - t
  return 3 * mt * mt * t * p1 + 3 * mt * t * t * p2 + t * t * t
}

function timeForProgress(targetProgress) {
  if (targetProgress <= 0) return 0
  if (targetProgress >= 1) return 1
  let lo = 0
  let hi = 1
  for (let i = 0; i < 16; i++) {
    const mid = (lo + hi) / 2
    if (bezierCoord(mid, 1, 1) < targetProgress) lo = mid
    else hi = mid
  }
  return bezierCoord((lo + hi) / 2, 0.22, 0.36)
}

function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/**
 * Compact flat semi-circular Nutri-Score A–E arc gauge with progressive wedge
 * illumination and a smooth eased needle sweep. Mount with `key={code}` so
 * switching products replays the sweep cleanly.
 */
export default function NutriScoreGauge({ grade, onInfo }) {
  const targetIndex = grade ? WEDGES.findIndex((w) => w.key === grade) : -1
  const isRated = targetIndex >= 0
  const targetDeg = isRated ? WEDGES[targetIndex].needleDeg : -72
  const reduced = prefersReducedMotion()

  const [needleDeg, setNeedleDeg] = useState(() => (reduced && isRated ? targetDeg : -72))
  const [litUpTo, setLitUpTo] = useState(() => (reduced && isRated ? targetIndex : -1))
  const [settled, setSettled] = useState(() => reduced || !isRated)

  useEffect(() => {
    if (!isRated || reduced) return undefined
    const timers = []

    // Hold needle resting at A for 200ms, then sweep smoothly to the target grade.
    timers.push(
      setTimeout(() => {
        setLitUpTo(0)
        setNeedleDeg(targetDeg)

        if (targetIndex === 0) {
          timers.push(setTimeout(() => setSettled(true), 220))
          return
        }

        const totalAngle = targetIndex * 36
        for (let step = 1; step <= targetIndex; step++) {
          // Cross into wedge `step` halfway through the previous wedge's boundary (`step - 0.5`).
          const progress = ((step - 0.5) * 36) / totalAngle
          const delay = Math.round(timeForProgress(progress) * SWEEP_MS)
          timers.push(setTimeout(() => setLitUpTo(step), delay))
        }
        timers.push(setTimeout(() => setSettled(true), SWEEP_MS))
      }, HOLD_MS),
    )

    return () => {
      for (const id of timers) clearTimeout(id)
    }
  }, [isRated, reduced, targetDeg, targetIndex])

  const label = isRated
    ? `Nutri-Score ${WEDGES[targetIndex].label}`
    : 'Nutri-Score not rated'

  return (
    <button
      type="button"
      onClick={onInfo}
      aria-label={`${label}. Tap to learn how Nutri-Score works.`}
      className="group flex flex-col items-start text-left bg-transparent border-0 p-0 cursor-pointer focus-visible:rounded-[10px]"
    >
      <span
        className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider mb-0.5"
        style={{ color: 'var(--ink-muted)' }}
      >
        Nutri-Score
        <Info size={12} strokeWidth={2.2} aria-hidden="true" className="opacity-70 group-hover:opacity-100" />
      </span>

      <svg
        viewBox="0 0 180 94"
        className="block w-full max-w-[172px] h-auto overflow-visible"
        role="img"
        aria-hidden="true"
      >
        {WEDGES.map((w, idx) => {
          const isLit = isRated && idx <= litUpTo
          const isActive = isRated && settled && idx === targetIndex
          const midpoint = polarToCartesian(CX, CY, LABEL_R, (w.startDeg + w.endDeg) / 2)

          return (
            <g key={w.key}>
              <path
                d={describeWedge(w.startDeg, w.endDeg)}
                fill={isLit ? w.color : '#EFEDE4'}
                fillOpacity={!isLit ? 1 : isActive ? 1 : settled ? 0.58 : 0.9}
                stroke="#2B2118"
                strokeWidth={isActive ? 2.6 : 1.5}
                strokeOpacity={isActive ? 1 : isLit ? 0.85 : 0.35}
                strokeLinejoin="round"
                style={{
                  transition: reduced ? 'none' : 'fill 160ms ease, fill-opacity 220ms ease, stroke-width 180ms ease',
                }}
              />
              <text
                x={midpoint.x}
                y={midpoint.y + 4.5}
                textAnchor="middle"
                fontSize={isActive ? 14 : 11.5}
                fontWeight={isActive ? 800 : 700}
                fill={isLit ? w.text : '#6B6256'}
                opacity={!isLit ? 0.65 : isActive ? 1 : settled ? 0.85 : 0.95}
                style={{
                  fontFamily: 'var(--font-body)',
                  transition: reduced ? 'none' : 'fill 160ms ease, opacity 200ms ease',
                }}
              >
                {w.label}
              </text>
            </g>
          )
        })}

        {isRated && (
          <g transform={`translate(${CX} ${CY})`}>
            <g
              style={{
                transform: `rotate(${needleDeg}deg)`,
                transformOrigin: '0px 0px',
                transition: reduced ? 'none' : `transform ${SWEEP_MS}ms ${EASING}`,
              }}
            >
              <polygon
                points="-3.4,4 -1.2,-52 0,-59 1.2,-52 3.4,4"
                fill="#2B2118"
              />
            </g>
            <circle cx="0" cy="0" r="6.5" fill="#2B2118" />
            <circle cx="0" cy="0" r="2.4" fill="#FAFAF7" />
          </g>
        )}
      </svg>

      {!isRated && (
        <span className="text-[11px] font-semibold -mt-1 ml-1" style={{ color: 'var(--ink-muted)' }}>
          Not rated
        </span>
      )}
    </button>
  )
}
