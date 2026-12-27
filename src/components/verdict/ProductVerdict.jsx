import { useState } from 'react'
import { ArrowLeft, Camera, ChevronDown, Plus, RotateCcw } from 'lucide-react'
import { buildProductSummary } from '../../lib/verdict'
import { OPEN_FOOD_FACTS_URL } from '../../lib/constants'
import Button from '../ui/Button'

const FLAG_STYLES = {
  good: { background: 'var(--brand-tint)', borderColor: 'var(--brand)', color: 'var(--brand)' },
  moderate: { background: 'var(--carrot-tint)', borderColor: 'var(--carrot)', color: 'var(--carrot)' },
  warn: { background: 'var(--danger-tint)', borderColor: 'var(--danger)', color: 'var(--danger)' },
  neutral: { background: 'var(--bg-sunk)', borderColor: 'var(--border)', color: 'var(--ink)' },
}

const NUTRI_GRADES = [
  { key: 'a', label: 'A', color: '#1E6B3E', text: '#FFFFFF' },
  { key: 'b', label: 'B', color: '#5A9A3E', text: '#FFFFFF' },
  { key: 'c', label: 'C', color: '#E6B800', text: '#2B2118' },
  { key: 'd', label: 'D', color: '#F28A1E', text: '#2B2118' },
  { key: 'e', label: 'E', color: '#D8321F', text: '#FFFFFF' },
]

export default function ProductVerdict({
  product,
  cacheStatus,
  photoReading = false,
  onBack,
  onTakePhoto,
  onAddToForage,
  onScanAnother,
}) {
  const [imgFailed, setImgFailed] = useState(false)
  const [showIngredients, setShowIngredients] = useState(false)
  const [showAdditives, setShowAdditives] = useState(false)

  const summary = buildProductSummary(product)
  const novaToneStyle = FLAG_STYLES[summary.nova.tone] ?? FLAG_STYLES.neutral
  // Drop duplicate "N additives listed" chip when the collapsible Additives row below covers it.
  const visibleFlags = summary.additives.length > 0
    ? summary.flags.filter((f) => f.id !== 'additives-listed')
    : summary.flags

  return (
    <div className="space-y-4 fade-in pb-2">
      {/* Compact top navigation bar replacing the big Check hero while reading a result */}
      {(onBack || onTakePhoto) && (
        <div className="flex items-center justify-between gap-2 pb-1">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm font-bold py-1 pr-2 cursor-pointer hover:underline underline-offset-2"
              style={{ color: 'var(--ink)' }}
            >
              <ArrowLeft size={16} strokeWidth={2.3} />
              Check
            </button>
          ) : <span />}

          {onTakePhoto && (
            <button
              type="button"
              onClick={onTakePhoto}
              disabled={photoReading}
              className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full border-[1.5px] cursor-pointer hover:bg-[var(--bg-sunk)] transition-colors disabled:opacity-60"
              style={{ background: 'var(--surface)', borderColor: 'var(--ink)', color: 'var(--ink)' }}
            >
              <Camera size={14} strokeWidth={2.1} />
              {photoReading ? 'Reading…' : 'Take photo'}
            </button>
          )}
        </div>
      )}

      {/* Product header */}
      <div className="flex items-start gap-3.5">
        {summary.imageUrl && !imgFailed ? (
          <img
            src={summary.imageUrl}
            alt={summary.displayName}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-[72px] h-[72px] rounded-[12px] object-contain border-2 shrink-0 bg-white p-1"
            style={{ borderColor: 'var(--ink)' }}
          />
        ) : null}

        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="text-[26px] leading-tight break-words" style={{ color: 'var(--ink)' }}>
            {summary.displayName}
          </h1>
          {(summary.brand || summary.quantity) && (
            <p className="text-sm font-medium m-0" style={{ color: 'var(--ink-muted)' }}>
              {[summary.brand, summary.quantity].filter(Boolean).join(' · ')}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <span
              className="font-mono text-[11px] font-semibold px-2 py-0.5 rounded-full border"
              style={{ background: 'var(--bg-sunk)', borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
            >
              {summary.code}
            </span>
            {cacheStatus === 'stale' && (
              <span
                className="text-[11px] font-semibold px-2 py-0.5 rounded-full border-[1.5px]"
                style={{ background: 'var(--butter-tint)', borderColor: 'var(--ink)', color: 'var(--butter-ink)' }}
              >
                Cached copy
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Unified Nutri-Score & NOVA summary strip */}
      <section
        className="grid grid-cols-[1fr_auto] items-center gap-4 py-3.5 border-t border-b"
        style={{ borderColor: 'var(--border)' }}
        aria-label="Summary scores"
      >
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider m-0 mb-1.5" style={{ color: 'var(--ink-muted)' }}>
            Nutri-Score
          </p>
          <div
            className="inline-flex items-center gap-1"
            role="img"
            aria-label={summary.nutriscore.grade ? `Nutri-Score ${summary.nutriscore.label}` : 'Nutri-Score not available'}
          >
            {NUTRI_GRADES.map((g) => {
              const active = summary.nutriscore.grade === g.key
              return (
                <span
                  key={g.key}
                  className="inline-grid place-items-center font-bold"
                  style={{
                    width: active ? 32 : 24,
                    height: active ? 32 : 24,
                    borderRadius: 7,
                    background: active ? g.color : 'var(--bg-sunk)',
                    color: active ? g.text : 'var(--ink-muted)',
                    border: active ? '2px solid var(--ink)' : '1px solid var(--border)',
                    boxShadow: active ? '0 2px 0 var(--ink)' : 'none',
                    fontSize: active ? 15 : 11,
                    opacity: active || !summary.nutriscore.grade ? 1 : 0.65,
                  }}
                >
                  {g.label}
                </span>
              )
            })}
            {!summary.nutriscore.grade && (
              <span className="text-xs ml-1.5" style={{ color: 'var(--ink-muted)' }}>
                Not rated
              </span>
            )}
          </div>
        </div>

        <div className="pl-4 border-l text-right max-w-[155px]" style={{ borderColor: 'var(--border)' }}>
          <p className="text-[11px] font-bold uppercase tracking-wider m-0 mb-1.5" style={{ color: 'var(--ink-muted)' }}>
            Processing
          </p>
          <span
            className="inline-flex items-center px-2.5 py-0.5 rounded-full border-[1.5px] text-xs font-bold"
            style={novaToneStyle}
            title={summary.nova.label}
          >
            {summary.nova.shortLabel}
          </span>
          <p className="text-[11px] leading-tight m-0 mt-1" style={{ color: 'var(--ink-muted)' }}>
            {summary.nova.label}
          </p>
        </div>
      </section>

      {/* Primary actions */}
      <div className="flex flex-wrap gap-2.5">
        <Button type="button" variant="primary" size="md" className="flex-1 min-w-[160px]" onClick={onAddToForage}>
          <Plus size={17} strokeWidth={2.5} />
          Add to Forage
        </Button>
        <Button type="button" variant="secondary" size="md" onClick={onScanAnother}>
          <RotateCcw size={15} strokeWidth={2.2} />
          Scan again
        </Button>
      </div>

      {/* Compact uniform label flags */}
      {visibleFlags.length > 0 && (
        <section className="flex flex-wrap gap-1.5" aria-label="Label flags">
          {visibleFlags.map((flag) => {
            const st = FLAG_STYLES[flag.tone] ?? FLAG_STYLES.neutral
            const shortDetail = flag.detail ? flag.detail.replace(/\s+per\s+100\s+(?:g|ml)$/i, '') : ''
            return (
              <span
                key={flag.id}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border-[1.5px] text-xs font-bold leading-none whitespace-nowrap"
                style={st}
              >
                <span>{flag.label}</span>
                {shortDetail && (
                  <span className="font-medium opacity-80">· {shortDetail}</span>
                )}
              </span>
            )
          })}
        </section>
      )}

      {/* Clean 2-column ledger Nutrition facts (zero box clutter) */}
      <section className="pt-2 space-y-1.5">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[19px]" style={{ color: 'var(--ink)' }}>Nutrition facts</h2>
          <span className="text-xs font-semibold" style={{ color: 'var(--ink-muted)' }}>
            {summary.basisLabel}
          </span>
        </div>
        <dl className="grid grid-cols-2 gap-x-6 m-0 border-t" style={{ borderColor: 'var(--border)' }}>
          {summary.nutrients.map((item) => (
            <div
              key={item.key}
              className="flex items-baseline justify-between gap-2 py-2.5 border-b"
              style={{ borderColor: 'var(--border)' }}
            >
              <dt className="text-[13px] font-medium truncate" style={{ color: 'var(--ink-muted)' }}>
                {item.label}
              </dt>
              <dd className="text-[14px] font-bold tabular-nums whitespace-nowrap m-0" style={{ color: 'var(--ink)' }}>
                {item.display}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Allergens */}
      <section className="space-y-1.5">
        <h2 className="text-[19px]" style={{ color: 'var(--ink)' }}>Allergens</h2>
        {summary.allergens.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {summary.allergens.map((allergen) => (
              <span
                key={allergen}
                className="px-2.5 py-1 rounded-full border-[1.5px] text-xs font-bold"
                style={FLAG_STYLES.warn}
              >
                {allergen}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-sm m-0" style={{ color: 'var(--ink-muted)' }}>
            None reported in community data — check the physical package.
          </p>
        )}
      </section>

      {/* Expandable additives & ingredients */}
      <section className="border-t border-b" style={{ borderColor: 'var(--border)' }}>
        {summary.additives.length > 0 && (
          <div className="py-2 border-b" style={{ borderColor: 'var(--border)' }}>
            <button
              type="button"
              onClick={() => setShowAdditives((v) => !v)}
              aria-expanded={showAdditives}
              className="w-full flex items-center justify-between py-1 text-left cursor-pointer"
            >
              <span className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
                Additives listed ({summary.additives.length})
              </span>
              <ChevronDown
                size={16}
                style={{
                  color: 'var(--ink)',
                  transform: showAdditives ? 'rotate(180deg)' : 'rotate(0deg)',
                  transition: 'transform 0.15s ease',
                }}
              />
            </button>
            {showAdditives && (
              <div className="flex flex-wrap gap-1.5 pt-2 pb-1 fade-in">
                {summary.additives.map((code) => (
                  <span
                    key={code}
                    className="font-mono text-xs font-semibold px-2.5 py-0.5 rounded-full border"
                    style={{ background: 'var(--bg-sunk)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                  >
                    {code}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="py-2">
          <button
            type="button"
            onClick={() => setShowIngredients((v) => !v)}
            aria-expanded={showIngredients}
            className="w-full flex items-center justify-between py-1 text-left cursor-pointer"
          >
            <span className="text-sm font-bold" style={{ color: 'var(--ink)' }}>
              Ingredients list
            </span>
            <ChevronDown
              size={16}
              style={{
                color: 'var(--ink)',
                transform: showIngredients ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 0.15s ease',
              }}
            />
          </button>
          {showIngredients && (
            <p className="text-sm leading-relaxed m-0 pt-2 pb-1 fade-in" style={{ color: 'var(--ink-muted)' }}>
              {summary.ingredientsText || 'No ingredient list submitted yet for this product.'}
            </p>
          )}
        </div>
      </section>

      {/* Required legal/ODbL disclaimer */}
      <p className="text-xs leading-relaxed text-center px-2 m-0" style={{ color: 'var(--ink-muted)' }}>
        Community label data via{' '}
        <a
          href={`${OPEN_FOOD_FACTS_URL}/product/${encodeURIComponent(summary.code)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="font-semibold underline underline-offset-2"
          style={{ color: 'var(--ink)' }}
        >
          Open Food Facts
        </a>{' '}
        (ODbL). Informational only—always check the physical package for allergies and dietary needs.
      </p>
    </div>
  )
}
