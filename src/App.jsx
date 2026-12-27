import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Clock, ScanBarcode, Search, User } from 'lucide-react'
import { useAuth } from './hooks/useAuth'
import { lookupProduct } from './lib/checkApi'
import { resolveProductName, validateBarcode } from './lib/productParser'
import {
  clearHistory,
  readHistory,
  recordHistoryEntry,
  removeHistoryEntry,
} from './lib/historyStore'
import { FORAGE_FRIDGE_URL, FORAGE_HOME_URL } from './lib/constants'
import BrandWordmark from './components/ui/BrandMark'
import Toast from './components/ui/Toast'
import AuthView from './components/auth/AuthView'
import ProductVerdict from './components/verdict/ProductVerdict'
import AddToForageSheet from './components/verdict/AddToForageSheet'
import HistoryTab from './components/history/HistoryTab'
import ProfileTab from './components/profile/ProfileTab'

// Lazy-load scanner so barcode-detector/ponyfill never slows initial paint.
const BarcodeScanner = lazy(() => import('./components/scanner/BarcodeScanner'))

const TABS = [
  { id: 'check', label: 'Check', Icon: ScanBarcode },
  { id: 'history', label: 'History', Icon: Clock },
  { id: 'profile', label: 'Profile', Icon: User },
]

export default function App() {
  const { user, accessToken, loading: authLoading } = useAuth()

  const [tab, setTab] = useState('check')
  const [scannerOpen, setScannerOpen] = useState(false)
  const [manualCode, setManualCode] = useState('')
  const [manualError, setManualError] = useState('')

  const [lookupState, setLookupState] = useState('idle') // idle | loading | found | not_found | error
  const [activeCode, setActiveCode] = useState('')
  const [product, setProduct] = useState(null)
  const [cacheStatus, setCacheStatus] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [sheetOpen, setSheetOpen] = useState(false)

  const [history, setHistory] = useState(() => readHistory())
  const [toast, setToast] = useState(null)
  const toastTimerRef = useRef(null)
  const manualInputRef = useRef(null)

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
  }, [])

  const runLookup = useCallback(async (rawCode) => {
    const code = validateBarcode(rawCode)
    if (!code) {
      setManualError('Enter an 8 to 14 digit EAN or UPC barcode.')
      return
    }

    setTab('check')
    setManualError('')
    setActiveCode(code)
    setProduct(null)
    setErrorMessage('')
    setLookupState('loading')

    const result = await lookupProduct(code, { accessToken })

    if (result.status === 'found') {
      setProduct(result.product)
      setCacheStatus(result.cacheStatus || '')
      setLookupState('found')
      setHistory(recordHistoryEntry(result.product))
      return
    }
    if (result.status === 'not_found') {
      setLookupState('not_found')
      return
    }
    if (result.status === 'invalid') {
      setLookupState('idle')
      setManualError(result.message || 'Enter an 8 to 14 digit barcode.')
      return
    }

    setErrorMessage(result.message || 'Could not look up that barcode right now.')
    setLookupState('error')
  }, [accessToken])

  const handleManualSubmit = (e) => {
    e.preventDefault()
    const code = validateBarcode(manualCode)
    if (!code) {
      setManualError('Enter 8 to 14 digits from under the barcode.')
      return
    }
    setManualCode(code)
    runLookup(code)
  }

  const handleReset = () => {
    setLookupState('idle')
    setProduct(null)
    setActiveCode('')
    setCacheStatus('')
    setErrorMessage('')
    setManualError('')
  }

  const handleOpenManual = () => {
    setScannerOpen(false)
    handleReset()
    setTab('check')
    setTimeout(() => manualInputRef.current?.focus(), 60)
  }

  const handleHistorySelect = (savedProduct) => {
    setProduct(savedProduct)
    setActiveCode(savedProduct.code || '')
    setCacheStatus('history')
    setLookupState('found')
    setTab('check')
  }

  if (authLoading) {
    return (
      <div className="min-h-screen grid place-items-center" style={{ background: 'var(--bg)' }}>
        <span className="spinner" style={{ width: 22, height: 22, color: 'var(--brand)' }} aria-label="Loading Forage Check" />
      </div>
    )
  }

  if (!user) {
    return <AuthView />
  }

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--bg)' }}>
      {/* Top header */}
      <header
        className="sticky top-0 z-30 border-b"
        style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
      >
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setTab('check')}
            className="cursor-pointer bg-transparent border-0 p-0"
            aria-label="Forage Check home"
          >
            <BrandWordmark size={26} />
          </button>

          <a
            href={FORAGE_HOME_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full border hover:bg-[var(--bg-sunk)] transition-colors"
            style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)', background: 'var(--surface)' }}
          >
            Forage
            <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </div>
      </header>

      {/* Main content */}
      <main
        className="flex-1 w-full max-w-lg mx-auto px-4 pt-5"
        style={{ paddingBottom: 'calc(5.75rem + env(safe-area-inset-bottom, 0px))' }}
      >
        {tab === 'check' && (
          <div className="space-y-4">
            {lookupState === 'idle' && (
              <div className="space-y-4 fade-in">
                <div className="space-y-1.5 pt-2">
                  <h1 className="text-[32px]" style={{ color: 'var(--ink)' }}>
                    Check a label
                  </h1>
                  <p className="text-[15px] leading-relaxed m-0" style={{ color: 'var(--ink-muted)' }}>
                    Scan a grocery barcode for Nutri-Score, NOVA, and factual nutrient flags—no ads, no guesswork.
                  </p>
                </div>

                {/* Primary scan card */}
                <section className="hairline-card p-6 text-center space-y-4">
                  <span
                    className="w-14 h-14 rounded-full grid place-items-center mx-auto"
                    style={{ background: 'var(--butter-tint)', border: '1px solid var(--border)', color: 'var(--ink)' }}
                    aria-hidden="true"
                  >
                    <ScanBarcode size={26} strokeWidth={1.9} />
                  </span>
                  <div className="space-y-1">
                    <p className="text-[17px] font-semibold m-0" style={{ color: 'var(--ink)' }}>
                      Ready to scan
                    </p>
                    <p className="text-sm m-0" style={{ color: 'var(--ink-muted)' }}>
                      Point at the EAN or UPC barcode on any package.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="w-full h-12 rounded-[12px] font-semibold text-[15px] text-white inline-flex items-center justify-center gap-2 transition-colors hover:brightness-95 cursor-pointer"
                    style={{ background: 'var(--brand)' }}
                  >
                    <ScanBarcode size={18} strokeWidth={2} />
                    Scan barcode
                  </button>
                </section>

                {/* Manual barcode entry */}
                <section className="hairline-card p-4 space-y-3">
                  <form onSubmit={handleManualSubmit} className="space-y-2.5">
                    <label
                      htmlFor="barcode-input"
                      className="block text-sm font-semibold"
                      style={{ color: 'var(--ink)' }}
                    >
                      Type barcode manually
                    </label>
                    <div className="flex gap-2">
                      <input
                        ref={manualInputRef}
                        id="barcode-input"
                        type="text"
                        inputMode="numeric"
                        autoComplete="off"
                        placeholder="e.g. 3017620422003"
                        value={manualCode}
                        onChange={(e) => {
                          setManualCode(e.target.value)
                          if (manualError) setManualError('')
                        }}
                        className="flex-1 min-w-0 px-3.5 py-2.5 rounded-[10px] border text-[15px] font-mono outline-none focus:border-[var(--ink)]"
                        style={{ background: 'var(--bg)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                      />
                      <button
                        type="submit"
                        disabled={!manualCode.trim()}
                        className="px-4 h-[46px] rounded-[10px] border font-semibold text-sm inline-flex items-center gap-1.5 hover:bg-[var(--bg-sunk)] cursor-pointer disabled:opacity-50"
                        style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                      >
                        <Search size={15} />
                        Check
                      </button>
                    </div>
                    {manualError && (
                      <p role="alert" className="text-xs m-0" style={{ color: 'var(--danger)' }}>
                        {manualError}
                      </p>
                    )}
                    <p className="text-xs m-0" style={{ color: 'var(--ink-muted)' }}>
                      8 to 14 digits printed beneath the lines.
                    </p>
                  </form>
                </section>

                {/* Recent quick strip */}
                {history.length > 0 && (
                  <div className="pt-1 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-semibold uppercase tracking-wider m-0" style={{ color: 'var(--ink-muted)' }}>
                        Recent
                      </p>
                      <button
                        type="button"
                        onClick={() => setTab('history')}
                        className="text-xs font-semibold cursor-pointer"
                        style={{ color: 'var(--brand)' }}
                      >
                        See all
                      </button>
                    </div>
                    <div className="space-y-1.5">
                      {history.slice(0, 3).map((entry) => (
                        <button
                          key={entry.code}
                          type="button"
                          onClick={() => handleHistorySelect(entry.product)}
                          className="hairline-card w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--bg)] cursor-pointer"
                        >
                          <span className="text-sm font-medium truncate" style={{ color: 'var(--ink)' }}>
                            {resolveProductName(entry.product) || entry.product?.product_name || entry.code}
                          </span>
                          <span className="font-mono text-[11px] shrink-0" style={{ color: 'var(--ink-muted)' }}>
                            {entry.code}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <p className="text-xs leading-relaxed text-center pt-2 m-0" style={{ color: 'var(--ink-muted)' }}>
                  Community label data via Open Food Facts (ODbL). Informational only—always check the physical package for allergies and dietary needs.
                </p>
              </div>
            )}

            {lookupState === 'loading' && (
              <section className="hairline-card p-10 text-center space-y-3 fade-in" role="status">
                <span className="spinner mx-auto" style={{ width: 22, height: 22, color: 'var(--brand)' }} />
                <p className="text-[15px] font-medium m-0" style={{ color: 'var(--ink)' }}>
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
                onAddToForage={() => setSheetOpen(true)}
                onScanAnother={() => {
                  handleReset()
                  setScannerOpen(true)
                }}
              />
            )}

            {(lookupState === 'not_found' || lookupState === 'error') && (
              <section className="hairline-card p-6 text-center space-y-4 fade-in" role="status">
                <h2 className="text-[24px]" style={{ color: 'var(--ink)' }}>
                  {lookupState === 'not_found' ? 'No label found' : 'Lookup unavailable'}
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
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      handleReset()
                      setScannerOpen(true)
                    }}
                    className="w-full h-11 rounded-[10px] font-semibold text-sm text-white cursor-pointer"
                    style={{ background: 'var(--brand)' }}
                  >
                    Scan another barcode
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenManual}
                    className="w-full h-11 rounded-[10px] border font-semibold text-sm hover:bg-[var(--bg-sunk)] cursor-pointer"
                    style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                  >
                    Type barcode manually
                  </button>
                </div>
              </section>
            )}
          </div>
        )}

        {tab === 'history' && (
          <HistoryTab
            entries={history}
            onSelect={handleHistorySelect}
            onRemove={(code) => setHistory(removeHistoryEntry(code))}
            onClear={() => {
              setHistory(clearHistory())
              showToast({ tone: 'info', message: 'Scan history cleared.' })
            }}
          />
        )}

        {tab === 'profile' && (
          <ProfileTab
            user={user}
            onError={(msg) => showToast({ tone: 'error', message: msg })}
          />
        )}
      </main>

      {/* Bottom navigation (3 tabs: Check, History, Profile) */}
      <nav
        aria-label="Main navigation"
        className="fixed bottom-0 inset-x-0 z-30 border-t"
        style={{
          background: 'var(--surface)',
          borderColor: 'var(--border)',
          paddingBottom: 'env(safe-area-inset-bottom, 0px)',
        }}
      >
        <div className="max-w-lg mx-auto grid grid-cols-3 h-[60px]">
          {TABS.map(({ id, label, Icon }) => {
            const active = tab === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-current={active ? 'page' : undefined}
                className="relative flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer"
                style={{ color: active ? 'var(--brand)' : 'var(--ink-muted)' }}
              >
                {active && (
                  <span
                    className="absolute top-0 inset-x-8 h-[2.5px] rounded-b-full"
                    style={{ background: 'var(--brand)' }}
                    aria-hidden="true"
                  />
                )}
                <Icon size={20} strokeWidth={active ? 2.25 : 1.75} />
                {label}
              </button>
            )
          })}
        </div>
      </nav>

      {/* Live scanner overlay */}
      {scannerOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 grid place-items-center" style={{ background: '#1B1612', color: '#FFFFFF' }}>
              <span className="spinner" style={{ width: 22, height: 22, color: 'var(--butter)' }} />
            </div>
          }
        >
          <BarcodeScanner
            onDetect={(code) => {
              setScannerOpen(false)
              runLookup(code)
            }}
            onClose={() => setScannerOpen(false)}
            onManualFallback={handleOpenManual}
          />
        </Suspense>
      )}

      {/* Editable Add to Forage sheet */}
      {sheetOpen && product && (
        <AddToForageSheet
          product={product}
          userId={user.id}
          onClose={() => setSheetOpen(false)}
          onSaved={(saved) => {
            setSheetOpen(false)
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
