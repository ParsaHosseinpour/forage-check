import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { SCALE_INFO } from '../../lib/scaleInfo'
import Button from './Button'

/**
 * Calm bottom sheet explaining either the Nutri-Score (A–E) or NOVA (1–4) scale
 * in two plain sentences. Closes on Escape, backdrop tap, or Got it.
 */
export default function ScaleInfoSheet({ scale, onClose }) {
  const info = scale ? SCALE_INFO[scale] : null
  const closeBtnRef = useRef(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!info) return undefined
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    closeBtnRef.current?.focus()
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onCloseRef.current?.()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      opener?.focus?.()
    }
  }, [info])

  if (!info) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="scale-info-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ background: 'rgba(43, 33, 24, 0.5)' }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className="sheet-enter w-full sm:max-w-sm rounded-t-[20px] sm:rounded-[18px] border-t-[2.5px] sm:border-[2.5px] p-5 space-y-4"
        style={{
          background: 'var(--bg)',
          borderColor: 'var(--ink)',
          boxShadow: '0 6px 0 var(--ink)',
          paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="scale-info-title" className="text-[24px]" style={{ color: 'var(--ink)' }}>
            {info.title}
          </h2>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full grid place-items-center hover:bg-[var(--bg-sunk)] cursor-pointer shrink-0"
            style={{ color: 'var(--ink)' }}
          >
            <X size={18} />
          </button>
        </div>

        <p className="text-sm leading-relaxed m-0" style={{ color: 'var(--ink-muted)' }}>
          {info.description}
        </p>

        <ul className="list-none p-0 m-0 space-y-1.5">
          {info.legend.map((item) => (
            <li key={item.key} className="flex items-center gap-2.5 text-sm">
              <span
                className="w-6 h-6 rounded-[6px] grid place-items-center text-xs font-bold shrink-0 border-[1.5px]"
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

        <Button type="button" variant="secondary" size="md" className="w-full" onClick={onClose}>
          Got it
        </Button>
      </div>
    </div>
  )
}
