import { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, Clock, Download, ScanBarcode, User, X } from 'lucide-react'
import { useAuth } from './hooks/useAuth'
import { useInstallPrompt } from './hooks/useInstallPrompt'
import { lookupProduct } from './lib/checkApi'
import { signOut } from './lib/supabase'
import { resolveProductName, validateBarcode } from './lib/productParser'
import {
  clearHistory,
  markHistoryAddedToForage,
  readHistory,
  recordHistoryEntry,
  removeHistoryEntry,
} from './lib/historyStore'
import { FORAGE_FRIDGE_URL, SAMPLE_BARCODES } from './lib/constants'
import BrandWordmark from './components/ui/BrandMark'
import Button from './components/ui/Button'
import ErrorBoundary from './components/ui/ErrorBoundary'
import ProductThumb from './components/ui/ProductThumb'
import Toast from './components/ui/Toast'
import PageBand from './components/layout/PageBand'
import AuthView from './components/auth/AuthView'
import ProductVerdict from './components/verdict/ProductVerdict'
import AddToForageSheet from './components/verdict/AddToForageSheet'
import HistoryTab from './components/history/HistoryTab'
import ProfileTab from './components/profile/ProfileTab'

const TAB_META = {
  check: { id: 'check', label: 'Check', Icon: ScanBarcode, hue: '#1E6B3E', ink: '#FFFFFF' },
  history: { id: 'history', label: 'History', Icon: Clock, hue: '#EA6A8E', ink: '#2B2118' },
  profile: { id: 'profile', label: 'Profile', Icon: User, hue: '#FFD23F', ink: '#2B2118' },
}

const TABS = [TAB_META.check, TAB_META.history, TAB_META.profile]

export default function App() {
  const { user, loading: authLoading } = useAuth()

  if (authLoading) {
    return (
      <div
        role="status"
        className="min-h-screen grid place-items-center"
        style={{ background: 'var(--bg)' }}
      >
        <span className="spinner" style={{ width: 24, height: 24, color: 'var(--brand)' }} aria-label="Loading Forage Check" />
      </div>
    )
  }

  if (!user) {
    return <AuthView />
  }

  // Keying by user.id guarantees all local state resets on sign-out or account switch.
  return <AuthenticatedApp key={user.id} user={user} />
}

function AuthenticatedApp({ user }) {
  const { canInstall, install } = useInstallPrompt()

  const [tab, setTab] = useState('check')
  const [installChipDismissed, setInstallChipDismissed] = useState(false)
  const [manualCode, setManualCode] = useState('')
  const [manualError, setManualError] = useState('')
  const [photoReading, setPhotoReading] = useState(false)
  const [photoError, setPhotoError] = useState('')

  const [lookupState, setLookupState] = useState('idle') // idle | loading | found | not_found | unauthorized | error
  const [activeCode, setActiveCode] = useState('')
  const [product, setProduct] = useState(null)
  const [cacheStatus, setCacheStatus] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [sheetOpen, setSheetOpen] = useState(false)

  const [history, setHistory] = useState(() => readHistory(user.id))
  const [toast, setToast] = useState(null)
  const toastTimerRef = useRef(null)
  const lookupSeqRef = useRef(0)
  const lookupAbortRef = useRef(null)
  const manualInputRef = useRef(null)
  const photoInputRef = useRef(null)

  const showToast = useCallback((next) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    setToast(next)
    toastTimerRef.current = setTimeout(() => {
      setToast(null)
      toastTimerRef.current = null
    }, 4500)
  }, [])

  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    lookupAbortRef.current?.abort()
  }, [])

  const runLookup = useCallback(async (rawCode) => {
    const code = validateBarcode(rawCode)
    if (!code) {
      setManualError('Enter an 8–14 digit barcode.')
      return
    }

    lookupAbortRef.current?.abort()
    const controller = new AbortController()
    lookupAbortRef.current = controller
    const seq = lookupSeqRef.current + 1
    lookupSeqRef.current = seq

    setTab('check')
    setManualError('')
    setPhotoError('')
    setActiveCode(code)
    setProduct(null)
    setErrorMessage('')
    setLookupState('loading')

    const result = await lookupProduct(code, { signal: controller.signal })

    if (seq !== lookupSeqRef.current || result.status === 'aborted') {
      return
    }

    if (result.status === 'found') {
      setProduct(result.product)
      setCacheStatus(result.cacheStatus || '')
      setLookupState('found')
      const saved = recordHistoryEntry(result.product, { userId: user.id })
      setHistory(saved.entries)
      if (!saved.ok) {
        showToast({ tone: 'info', message: 'Saved history is full on this browser.' })
      } else if (saved.pruned) {
        showToast({ tone: 'info', message: 'Trimmed older local history items to free storage.' })
      }
      return
    }
    if (result.status === 'not_found') {
      setLookupState('not_found')
      return
    }
    if (result.status === 'invalid') {
      setLookupState('idle')
      setManualError(result.message || 'Enter an 8–14 digit barcode.')
      return
    }
    if (result.status === 'unauthorized') {
      setErrorMessage(result.message || 'Your session expired. Please sign in again.')
      setLookupState('unauthorized')
      return
    }

    setErrorMessage(result.message || 'Could not look up that barcode right now.')
    setLookupState('error')
  }, [showToast, user.id])

  const handleManualSubmit = (e) => {
    e.preventDefault()
    const code = validateBarcode(manualCode)
    if (!code) {
      setManualError('Enter 8–14 digits from under the barcode.')
      return
    }
    setManualCode(code)
    runLookup(code)
  }

  const handleReset = () => {
    lookupSeqRef.current += 1
    lookupAbortRef.current?.abort()
    lookupAbortRef.current = null
    setLookupState('idle')
    setProduct(null)
    setActiveCode('')
    setCacheStatus('')
    setErrorMessage('')
    setManualError('')
    setPhotoError('')
  }

  const handleOpenManual = () => {
    handleReset()
    setTab('check')
    setTimeout(() => manualInputRef.current?.focus(), 60)
  }

  const handlePhotoSelected = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return

    lookupSeqRef.current += 1
    lookupAbortRef.current?.abort()
    lookupAbortRef.current = null

    setTab('check')
    setPhotoError('')
    setManualError('')
    setLookupState('idle')
    setPhotoReading(true)

    try {
      const { decodeBarcodeFile } = await import('./lib/barcodeDecoder')
      const { code } = await decodeBarcodeFile(file)
      if (!code) {
        setPhotoError('No barcode found in that photo. Try sharper light, closer framing, or type the digits.')
        return
      }
      setManualCode(code)
      await runLookup(code)
    } catch (err) {
      setPhotoError(
        err?.userFacing && err?.message
          ? err.message
          : 'Could not read a barcode from that photo. Try another shot or type the digits.',
      )
    } finally {
      setPhotoReading(false)
    }
  }

  const handleHistorySelect = (savedProduct) => {
    lookupSeqRef.current += 1
    lookupAbortRef.current?.abort()
    lookupAbortRef.current = null
    setProduct(savedProduct)
    setActiveCode(savedProduct.code || '')
    setCacheStatus('history')
    setLookupState('found')
    setPhotoError('')
    setTab('check')
  }

  const handleReauth = async () => {
    try {
      await signOut()
    } catch {
      showToast({ tone: 'error', message: 'Could not reset session. Try refreshing the page.' })
    }
  }

  const activeHue = TAB_META[tab] ?? TAB_META.check
  const userInitial = (user?.user_metadata?.full_name?.[0] || user?.email?.[0] || 'F').toUpperCase()

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--bg)' }}>
      {/* Shared photo picker (omits capture so mobile users can pick Camera or Photo Library) */}
      <input
        ref={photoInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,image/*"
        className="sr-only"
        tabIndex={-1}
        aria-label="Take or upload a barcode photo"
        onChange={handlePhotoSelected}
      />

      {/* Clean white masthead */}
      <header
        className="sticky top-0 z-30 border-b"
        style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              handleReset()
              setTab('check')
            }}
            className="cursor-pointer bg-transparent border-0 p-0"
            aria-label="Forage Check home"
          >
            <BrandWordmark size={28} />
          </button>

          <button
            type="button"
            onClick={() => setTab('profile')}
            aria-label="Profile and settings"
            className="w-[34px] h-[34px] rounded-full grid place-items-center font-bold text-sm border-2 cursor-pointer transition-colors duration-150"
            style={{
              background: activeHue.hue,
              color: activeHue.ink,
              borderColor: 'var(--ink)',
            }}
          >
            {userInitial}
          </button>
        </div>
      </header>

      {/* Main area — edge-to-edge color band + breathable #FAFAF7 paper */}
      <main
        className="flex-1 w-full"
        style={{ paddingBottom: 'calc(5.75rem + env(safe-area-inset-bottom, 0px))' }}
      >
        <ErrorBoundary resetKey={`${tab}:${lookupState}:${activeCode}`}>
        {tab === 'check' && (
          <div className="fade-in">
            {!(lookupState === 'found' && product) && (
              <PageBand
                bg="#1E6B3E"
                ink="#FFFFFF"
                title="Check a label"
                subtitle="Nutri-Score, NOVA, and factual label flags."
                actions={
                  <Button
                    type="button"
                    variant="accent"
                    size="md"
                    loading={photoReading}
                    onClick={() => photoInputRef.current?.click()}
                  >
                    <Camera size={16} strokeWidth={2.2} />
                    Take photo
                  </Button>
                }
              />
            )}

            <div className={`max-w-lg mx-auto px-4 ${lookupState === 'found' && product ? 'pt-3' : 'pt-5'} space-y-5`}>
              {lookupState === 'idle' && (
                <>
                  {photoReading && (
                    <div
                      role="status"
                      className="flex items-center gap-3 py-3 border-b"
                      style={{ borderColor: 'var(--border)', color: 'var(--ink)' }}
                    >
                      <span className="spinner" style={{ color: 'var(--brand)' }} />
                      <span className="text-sm font-medium">Reading barcode from photo…</span>
                    </div>
                  )}

                  {photoError && (
                    <p
                      role="alert"
                      className="text-sm font-medium rounded-[14px] border-2 px-4 py-3 m-0"
                      style={{
                        background: 'var(--danger-tint)',
                        borderColor: 'var(--ink)',
                        color: 'var(--danger)',
                      }}
                    >
                      {photoError}
                    </p>
                  )}

                  {/* Full-pill manual barcode input + tactile Check pill */}
                  <form onSubmit={handleManualSubmit} className="space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        ref={manualInputRef}
                        id="barcode-input"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        aria-label="8–14 digit barcode"
                        placeholder="8–14 digit barcode"
                        value={manualCode}
                        onChange={(e) => {
                          setManualCode(e.target.value)
                          if (manualError) setManualError('')
                        }}
                        className="flex-1 min-w-0 h-11 px-4 rounded-full border-2 text-[15px] font-mono outline-none transition-shadow focus:ring-[3px] focus:ring-[var(--butter)]"
                        style={{
                          background: 'var(--surface)',
                          borderColor: 'var(--ink)',
                          color: 'var(--ink)',
                        }}
                      />
                      <Button
                        type="submit"
                        variant="secondary"
                        size="md"
                        className="h-11 px-5 shrink-0"
                        disabled={!manualCode.trim()}
                      >
                        Check
                      </Button>
                    </div>
                    {manualError && (
                      <p role="alert" className="text-xs font-medium px-3 m-0" style={{ color: 'var(--danger)' }}>
                        {manualError}
                      </p>
                    )}
                  </form>

                  {/* Recent scans (when populated) OR Try a sample (when empty) */}
                  {history.length > 0 ? (
                    <section className="space-y-2">
                      <div className="flex items-center justify-between">
                        <h2
                          className="text-[12px] font-bold uppercase tracking-wider m-0"
                          style={{ fontFamily: 'var(--font-body)', color: 'var(--ink-muted)' }}
                        >
                          Recent scans
                        </h2>
                        <button
                          type="button"
                          onClick={() => setTab('history')}
                          className="text-xs font-bold underline underline-offset-2 cursor-pointer"
                          style={{ color: 'var(--ink)' }}
                        >
                          See all
                        </button>
                      </div>
                      <ul className="list-none p-0 m-0 border-t" style={{ borderColor: 'var(--border)' }}>
                        {history.slice(0, 3).map((entry) => {
                          const title = resolveProductName(entry.product) || entry.product?.product_name || entry.code
                          return (
                            <li key={entry.code} className="border-b" style={{ borderColor: 'var(--border)' }}>
                              <button
                                type="button"
                                onClick={() => handleHistorySelect(entry.product)}
                                className="w-full py-2.5 flex items-center gap-3 text-left hover:bg-[var(--bg-sunk)]/60 transition-colors cursor-pointer px-1"
                              >
                                <ProductThumb entry={entry} size={38} />
                                <span className="text-[15px] font-semibold truncate flex-1" style={{ color: 'var(--ink)' }}>
                                  {title}
                                </span>
                                <span className="font-mono text-[11px] shrink-0" style={{ color: 'var(--ink-muted)' }}>
                                  {entry.code}
                                </span>
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    </section>
                  ) : (
                    <section className="space-y-2">
                      <h2
                        className="text-[12px] font-bold uppercase tracking-wider m-0"
                        style={{ fontFamily: 'var(--font-body)', color: 'var(--ink-muted)' }}
                      >
                        Try a sample
                      </h2>
                      <div className="grid grid-cols-2 gap-2.5">
                        {SAMPLE_BARCODES.map((sample) => (
                          <button
                            key={sample.code}
                            type="button"
                            onClick={() => {
                              setManualCode(sample.code)
                              runLookup(sample.code)
                            }}
                            className="rounded-[14px] border-[1.5px] px-3.5 py-2.5 text-left transition-colors hover:bg-[var(--bg-sunk)] cursor-pointer min-w-0"
                            style={{
                              background: 'var(--surface)',
                              borderColor: 'var(--ink)',
                              color: 'var(--ink)',
                            }}
                          >
                            <span className="block text-[14px] font-bold leading-snug truncate">
                              {sample.label}
                            </span>
                            <span
                              className="block font-mono text-[11px] leading-snug truncate mt-0.5"
                              style={{ color: 'var(--ink-muted)' }}
                            >
                              {sample.code}
                            </span>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  {/* Small dismissible install chip when browser offers installation */}
                  {canInstall && !installChipDismissed && (
                    <div className="flex justify-center pt-1">
                      <span
                        className="inline-flex items-center gap-1 rounded-full border-[1.5px] pl-3 pr-1 py-1 text-xs font-bold"
                        style={{ background: 'var(--butter-tint)', borderColor: 'var(--ink)', color: 'var(--ink)' }}
                      >
                        <button
                          type="button"
                          onClick={install}
                          className="inline-flex items-center gap-1.5 pr-1.5 cursor-pointer"
                        >
                          <Download size={13} strokeWidth={2.3} />
                          Install Forage Check
                        </button>
                        <button
                          type="button"
                          onClick={() => setInstallChipDismissed(true)}
                          aria-label="Dismiss install suggestion"
                          className="w-5 h-5 rounded-full grid place-items-center hover:bg-black/10 cursor-pointer"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    </div>
                  )}

                  <p className="text-[11px] text-center m-0 pt-2" style={{ color: 'var(--ink-muted)' }}>
                    Data via Open Food Facts (ODbL) · Verify physical package.
                  </p>
                </>
              )}

              {lookupState === 'loading' && (
                <section className="py-12 text-center space-y-3 fade-in" role="status">
                  <span className="spinner mx-auto" style={{ width: 24, height: 24, color: 'var(--brand)' }} />
                  <p className="text-[16px] font-semibold m-0" style={{ color: 'var(--ink)' }}>
                    Looking up label…
                  </p>
                  {activeCode && (
                    <p className="text-xs font-mono m-0" style={{ color: 'var(--ink-muted)' }}>
                      {activeCode}
                    </p>
                  )}
                </section>
              )}

              {lookupState === 'found' && product && (
                <ProductVerdict
                  product={product}
                  cacheStatus={cacheStatus}
                  photoReading={photoReading}
                  onBack={handleReset}
                  onTakePhoto={() => photoInputRef.current?.click()}
                  onAddToForage={() => setSheetOpen(true)}
                />
              )}

              {(lookupState === 'not_found' || lookupState === 'unauthorized' || lookupState === 'error') && (
                <section className="tactile-card p-6 text-center space-y-4 fade-in" role="status">
                  <h2 className="text-[26px]" style={{ color: 'var(--ink)' }}>
                    {lookupState === 'not_found'
                      ? 'No label found'
                      : lookupState === 'unauthorized'
                        ? 'Session expired'
                        : 'Lookup unavailable'}
                  </h2>
                  <p className="text-sm leading-relaxed m-0" style={{ color: 'var(--ink-muted)' }}>
                    {lookupState === 'not_found' ? (
                      <>
                        Open Food Facts does not have an entry yet for{' '}
                        <span className="font-mono font-semibold" style={{ color: 'var(--ink)' }}>
                          {activeCode}
                        </span>
                        .
                      </>
                    ) : (
                      errorMessage
                    )}
                  </p>
                  <div className="flex flex-wrap justify-center gap-2.5">
                    {lookupState === 'unauthorized' ? (
                      <Button type="button" variant="primary" onClick={handleReauth}>
                        Sign in again
                      </Button>
                    ) : (
                      <>
                        <Button
                          type="button"
                          variant="primary"
                          loading={photoReading}
                          onClick={() => photoInputRef.current?.click()}
                        >
                          <Camera size={16} strokeWidth={2.2} />
                          Take photo
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          onClick={handleOpenManual}
                        >
                          Type barcode
                        </Button>
                      </>
                    )}
                  </div>
                </section>
              )}
            </div>
          </div>
        )}

        {tab === 'history' && (
          <HistoryTab
            entries={history}
            onSelect={handleHistorySelect}
            onRemove={(code) => {
              const saved = removeHistoryEntry(code, { userId: user.id })
              setHistory(saved.entries)
              if (!saved.ok) showToast({ tone: 'error', message: 'Could not update saved history.' })
            }}
            onTakePhoto={() => {
              handleReset()
              setTab('check')
              photoInputRef.current?.click()
            }}
            onClear={() => {
              const cleared = clearHistory({ userId: user.id })
              setHistory(cleared.entries)
              showToast({
                tone: cleared.ok ? 'info' : 'error',
                message: cleared.ok ? 'Scan history cleared.' : 'Could not clear saved history.',
              })
            }}
          />
        )}

        {tab === 'profile' && (
          <ProfileTab
            user={user}
            entries={history}
            onClearHistory={() => {
              const cleared = clearHistory({ userId: user.id })
              setHistory(cleared.entries)
              showToast({
                tone: cleared.ok ? 'info' : 'error',
                message: cleared.ok ? 'Local scan history cleared.' : 'Could not clear local scan history.',
              })
            }}
            onError={(msg) => showToast({ tone: 'error', message: msg })}
          />
        )}
        </ErrorBoundary>
      </main>

      {/* Bottom navigation — exact parity with Forage's tactile tab bar */}
      <nav
        aria-label="Main navigation"
        className="fixed bottom-0 inset-x-0 z-30 border-t-2"
        style={{
          background: 'var(--bg)',
          borderColor: 'var(--ink)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        <div className="max-w-lg mx-auto grid grid-cols-3">
          {TABS.map(({ id, label, Icon, hue }) => {
            const active = tab === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-current={active ? 'page' : undefined}
                className="relative flex flex-col items-center gap-0.5 pt-3 pb-2.5 text-[11px] cursor-pointer"
                style={{
                  color: active ? 'var(--ink)' : 'var(--ink-muted)',
                  fontWeight: active ? 700 : 600,
                }}
              >
                <span
                  className="absolute -top-[2px] h-[5px] w-12 rounded-b-[3px]"
                  style={{
                    background: active ? hue : 'transparent',
                    boxShadow: active ? 'inset 0 0 0 1.5px var(--ink)' : 'none',
                  }}
                  aria-hidden="true"
                />
                <Icon size={20} strokeWidth={active ? 2.25 : 1.75} />
                {label}
              </button>
            )
          })}
        </div>
      </nav>

      {/* Editable Add to Forage sheet */}
      {sheetOpen && product && (
        <AddToForageSheet
          product={product}
          userId={user.id}
          onClose={() => setSheetOpen(false)}
          onSaved={(saved) => {
            setSheetOpen(false)
            const updated = markHistoryAddedToForage(product.code, { userId: user.id })
            setHistory(updated.entries)
            showToast({
              tone: 'success',
              message: `Added ${saved.name} to your Forage Fridge.`,
              href: FORAGE_FRIDGE_URL,
              actionLabel: 'Open Forage',
            })
          }}
        />
      )}

      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  )
}
