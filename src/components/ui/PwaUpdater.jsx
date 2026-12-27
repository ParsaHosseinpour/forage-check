import { useRegisterSW } from 'virtual:pwa-register/react'
import { RefreshCw } from 'lucide-react'

/**
 * Registers the service worker cleanly in production builds (`registerType: 'prompt'`)
 * and offers a calm reload pill when a newer deploy is ready — never silently
 * swapping cached chunks out from under an open tab.
 */
export default function PwaUpdater() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      const checkUpdate = () => registration.update().catch(() => {})
      window.setInterval(checkUpdate, 60 * 60 * 1000)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkUpdate()
      })
    },
  })

  if (!needRefresh) return null

  return (
    <div
      className="fixed inset-x-4 z-50 flex justify-center pointer-events-none"
      style={{ bottom: 'calc(5rem + env(safe-area-inset-bottom, 0px))' }}
      aria-live="polite"
    >
      <div
        role="status"
        className="pointer-events-auto fade-in w-full max-w-md flex items-center gap-3 px-4 py-3 rounded-[14px] border-2"
        style={{
          background: 'var(--ink)',
          borderColor: 'var(--ink)',
          color: '#FFFFFF',
          boxShadow: '0 3px 0 rgba(43, 33, 24, 0.25)',
        }}
      >
        <RefreshCw size={16} strokeWidth={2.2} style={{ color: 'var(--butter)' }} className="shrink-0" aria-hidden="true" />
        <p className="flex-1 text-sm font-medium leading-snug m-0">
          A new version of Forage Check is ready.
        </p>
        <button
          type="button"
          onClick={() => updateServiceWorker(true)}
          className="px-3.5 py-1.5 rounded-full text-xs font-bold border-[1.5px] cursor-pointer whitespace-nowrap"
          style={{ background: 'var(--butter)', color: 'var(--ink)', borderColor: '#FFFFFF' }}
        >
          Reload
        </button>
      </div>
    </div>
  )
}
