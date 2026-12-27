import { useState } from 'react'
import { ChevronDown, Plus, RotateCcw } from 'lucide-react'
import { buildProductSummary } from '../../lib/verdict'
import { OPEN_FOOD_FACTS_URL } from '../../lib/constants'

const FLAG_STYLES = {
  good: { background: 'var(--brand-tint)', borderColor: 'var(--brand-soft)', color: 'var(--brand)' },
  moderate: { background: 'var(--carrot-tint)', borderColor: 'var(--carrot-soft)', color: 'var(--carrot)' },
  warn: { background: 'var(--danger-tint)', borderColor: 'var(--danger-soft)', color: 'var(--danger)' },
  neutral: { background: 'var(--bg-sunk)', borderColor: 'var(--border)', color: 'var(--ink)' },
}

const NUTRI_GRADES = [
  { key: 'a', label: 'A', color: '#1E6B3E', text: '#FFFFFF' },
  { key: 'b', label: 'B', color: '#5A9A3E', text: '#FFFFFF' },
  { key: 'c', label: 'C', color: '#E6B800', text: '#2B2118' },
  { key: 'd', label: 'D', color: '#F28A1E', text: '#2B2118' },
  { key: 'e', label: 'E', color: '#D8321F', text: '#FFFFFF' },
]

export default function ProductVerdict({ product, cacheStatus, onAddToForage, onScanAnother }) {
  const [imgFailed, setImgFailed] = useState(false)
  const [showIngredients, setShowIngredients] = useState(false)
  const [showAdditives, setShowAdditives] = useState(false)

  const summary = buildProductSummary(product)
  const novaToneStyle = FLAG_STYLES[summary.nova.tone] ?? FLAG_STYLES.neutral

  return (
    <div className="space-y-4 fade-in">
      {/* Main product card */}
      <section className="hairline-card p-5 space-y-5" aria-label="Product label summary">
        <div className="flex items-start gap-4">
          {summary.imageUrl && !imgFailed ? (
            <img
              src={summary.imageUrl}
              alt={summary.displayName}
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-20 h-20 rounded-[10px] object-contain border shrink-0 bg-white p-1"
              style={{ borderColor: 'var(--border)' }}
            />
          ) : null}

          <div className="min-w-0 flex-1 space-y-1">
            <h2 className="text-[24px] leading-tight break-words" style={{ color: 'var(--ink)' }}>
              {summary.displayName}
            </h2>
            {(summary.brand || summary.quantity) && (
              <p className="text-sm m-0" style={{ color: 'var(--ink-muted)' }}>
                {[summary.brand, summary.quantity].filter(Boolean).join(' · ')}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span
                className="font-mono text-[11px] px-2 py-0.5 rounded-[6px] border"
                style={{ background: 'var(--bg-sunk)', borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
              >
                {summary.code}
              </span>
              {cacheStatus === 'stale' && (
                <span
                  className="text-[11px] px-2 py-0.5 rounded-[6px] border"
                  style={{ background: 'var(--butter-tint)', borderColor: 'var(--border)', color: 'var(--butter-ink)' }}
                >
                  Cached copy
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Nutri-Score & NOVA */}
        <div className="grid grid-cols-1 gap-3 pt-1 border-t" style={{ borderColor: 'var(--border)' }}>
          <div className="pt-3 flex items-center justify-between gap-3 flex-wrap">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider m-0 mb-1.5" style={{ color: 'var(--ink-muted)' }}>
                Nutri-Score
              </p>
              <div className="inline-flex items-center gap-1" role="img" aria-label={summary.nutriscore.grade ? `Nutri-Score ${summary.nutriscore.label}` : 'Nutri-Score not available'}>
                {NUTRI_GRADES.map((g) => {
                  const active = summary.nutriscore.grade === g.key
                  return (
                    <span
                      key={g.key}
                      className="inline-grid place-items-center font-bold transition-opacity"
                      style={{
                        width: active ? 34 : 26,
                        height: active ? 34 : 26,
                        borderRadius: 7,
                        background: active ? g.color : 'var(--bg-sunk)',
                        color: active ? g.text : 'var(--ink-muted)',
                        border: active ? '1.5px solid var(--ink)' : '1px solid var(--border)',
                        fontSize: active ? 15 : 12,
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

            <div className="text-left">
              <p className="text-[11px] font-semibold uppercase tracking-wider m-0 mb-1.5" style={{ color: 'var(--ink-muted)' }}>
                Processing
              </p>
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold"
                style={novaToneStyle}
                title={summary.nova.label}
              >
                {summary.nova.shortLabel}
              </span>
              <p className="text-[11px] m-0 mt-1" style={{ color: 'var(--ink-muted)' }}>
                {summary.nova.label}
              </p>
            </div>
          </div>
        </div>

        {/* Objective nutrient grid */}
        <div className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--border)' }}>
          <div className="flex items-center justify-between">
            <h3 className="text-[18px]" style={{ color: 'var(--ink)' }}>Nutrition facts</h3>
            <span className="text-xs font-medium" style={{ color: 'var(--ink-muted)' }}>
              {summary.basisLabel}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {summary.nutrients.map((item) => (
              <div
                key={item.key}
                className="rounded-[10px] border px-3 py-2.5"
                style={{ background: 'var(--bg)', borderColor: 'var(--border)' }}
              >
                <p className="text-[11px] font-medium m-0 truncate" style={{ color: 'var(--ink-muted)' }}>
                  {item.label}
                </p>
                <p className="text-[15px] font-semibold m-0 mt-0.5 tabular-nums" style={{ color: 'var(--ink)' }}>
                  {item.display}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Factual label flags */}
        {summary.flags.length > 0 && (
          <div className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--border)' }}>
            <h3 className="text-[18px]" style={{ color: 'var(--ink)' }}>Label flags</h3>
            <div className="flex flex-wrap gap-2">
              {summary.flags.map((flag) => {
                const st = FLAG_STYLES[flag.tone] ?? FLAG_STYLES.neutral
                return (
                  <span
                    key={flag.id}
                    className="inline-flex flex-col px-3 py-1.5 rounded-[10px] border text-left"
                    style={st}
                  >
                    <span className="text-xs font-semibold leading-snug">{flag.label}</span>
                    {flag.detail && (
                      <span className="text-[11px] opacity-80 leading-snug">{flag.detail}</span>
                    )}
                  </span>
                )
              })}
            </div>
          </div>
        )}

        {/* Allergens */}
        <div className="pt-3 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
          <h3 className="text-[18px]" style={{ color: 'var(--ink)' }}>Allergens</h3>
          {summary.allergens.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {summary.allergens.map((allergen) => (
                <span
                  key={allergen}
                  className="px-2.5 py-1 rounded-full border text-xs font-semibold"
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
        </div>

        {/* Expandable additives */}
        {summary.additives.length > 0 && (
          <div className="pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
            <button
              type="button"
              onClick={() => setShowAdditives((v) => !v)}
              aria-expanded={showAdditives}
              className="w-full flex items-center justify-between py-1 text-left cursor-pointer"
            >
              <span className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                Additives listed ({summary.additives.length})
              </span>
              <ChevronDown
                size={16}
                style={{
                  color: 'var(--ink-muted)',
                  transform: showAdditives ? 'rotate(180deg)' : 'rotate(0deg)',
                  transition: 'transform 0.15s ease',
                }}
              />
            </button>
            {showAdditives && (
              <div className="flex flex-wrap gap-1.5 pt-2.5 fade-in">
                {summary.additives.map((code) => (
                  <span
                    key={code}
                    className="font-mono text-xs px-2 py-0.5 rounded-[6px] border"
                    style={{ background: 'var(--bg-sunk)', borderColor: 'var(--border)', color: 'var(--ink)' }}
                  >
                    {code}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Collapsible raw ingredient list */}
        <div className="pt-3 border-t" style={{ borderColor: 'var(--border)' }}>
          <button
            type="button"
            onClick={() => setShowIngredients((v) => !v)}
            aria-expanded={showIngredients}
            className="w-full flex items-center justify-between py-1 text-left cursor-pointer"
          >
            <span className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
              Ingredients list
            </span>
            <ChevronDown
              size={16}
              style={{
                color: 'var(--ink-muted)',
                transform: showIngredients ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 0.15s ease',
              }}
            />
          </button>
          {showIngredients && (
            <p className="text-sm leading-relaxed m-0 pt-2.5 fade-in" style={{ color: 'var(--ink-muted)' }}>
              {summary.ingredientsText || 'No ingredient list submitted yet for this product.'}
            </p>
          )}
        </div>
      </section>

      {/* Primary actions */}
      <div className="space-y-2.5">
        <button
          type="button"
          onClick={onAddToForage}
          className="w-full h-12 rounded-[12px] font-semibold text-[15px] text-white inline-flex items-center justify-center gap-2 transition-colors hover:brightness-95 cursor-pointer"
          style={{ background: 'var(--brand)' }}
        >
          <Plus size={18} strokeWidth={2.25} />
          Add to Forage
        </button>

        <button
          type="button"
          onClick={onScanAnother}
          className="w-full h-11 rounded-[12px] border font-semibold text-[15px] inline-flex items-center justify-center gap-2 transition-colors hover:bg-[var(--bg-sunk)] cursor-pointer"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
        >
          <RotateCcw size={16} />
          Scan another item
        </button>
      </div>

      {/* Required legal/ODbL disclaimer */}
      <p className="text-xs leading-relaxed text-center px-2 m-0" style={{ color: 'var(--ink-muted)' }}>
        Community label data via{' '}
        <a
          href={`${OPEN_FOOD_FACTS_URL}/product/${encodeURIComponent(summary.code)}`}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2"
          style={{ color: 'var(--ink)' }}
        >
          Open Food Facts
        </a>{' '}
        (ODbL). Informational only—always check the physical package for allergies and dietary needs.
      </p>
    </div>
  )
}
