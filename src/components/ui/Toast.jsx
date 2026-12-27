import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react'

const TONE_META = {
  success: { Icon: CheckCircle2, iconColor: '#86D6A2' },
  error: { Icon: AlertCircle, iconColor: '#F5958A' },
  info: { Icon: Info, iconColor: '#FFD23F' },
}

export default function Toast({ toast, onDismiss }) {
  if (!toast) return null
  const { Icon, iconColor } = TONE_META[toast.tone] ?? TONE_META.info

  return (
    <div
      className="fixed inset-x-4 z-50 flex justify-center pointer-events-none"
      style={{ bottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))' }}
      aria-live="polite"
    >
      <div
        role="status"
        className="pointer-events-auto fade-in w-full max-w-md flex items-center gap-3 px-4 py-3 rounded-[12px] border"
        style={{
          background: 'var(--ink)',
          borderColor: 'var(--ink)',
          color: '#FFFFFF',
        }}
      >
        <Icon size={17} strokeWidth={2} style={{ color: iconColor }} className="shrink-0" aria-hidden="true" />
        <p className="flex-1 text-sm leading-snug m-0">{toast.message}</p>
        {toast.href && (
          <a
            href={toast.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-sm font-semibold underline underline-offset-2 whitespace-nowrap"
            style={{ color: 'var(--butter)' }}
          >
            {toast.actionLabel || 'Open'}
          </a>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss message"
          className="p-1 opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
          style={{ color: '#FFFFFF' }}
        >
          <X size={15} />
        </button>
      </div>
    </div>
  )
}
