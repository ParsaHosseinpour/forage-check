import { Clock, ScanBarcode, Trash2, X } from 'lucide-react'
import { formatRelativeTime } from '../../lib/historyStore'
import { normalizeNutriscore, normalizeNova } from '../../lib/verdict'
import { resolveProductName } from '../../lib/productParser'

export default function HistoryTab({ entries, onSelect, onRemove, onClear, onScan }) {
  return (
    <div className="space-y-3.5 fade-in">
      <div className="flex items-end justify-between gap-3 pt-1">
        <div className="space-y-0.5">
          <h1 className="text-[32px]" style={{ color: 'var(--ink)' }}>History</h1>
          {entries.length > 0 && (
            <p className="text-xs m-0" style={{ color: 'var(--ink-muted)' }}>
              Saved on this device ({entries.length})
            </p>
          )}
        </div>
        {entries.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-[8px] border hover:bg-[var(--bg-sunk)] transition-colors cursor-pointer"
            style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)', background: 'var(--surface)' }}
          >
            <Trash2 size={13} />
            Clear
          </button>
        )}
      </div>

      {!entries.length ? (
        <section className="hairline-card p-6 text-center space-y-3.5">
          <span
            className="w-11 h-11 rounded-full grid place-items-center mx-auto border"
            style={{ background: 'var(--bg-sunk)', borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
            aria-hidden="true"
          >
            <Clock size={20} strokeWidth={1.75} />
          </span>
          <div className="space-y-1">
            <h2 className="text-[20px]" style={{ color: 'var(--ink)' }}>No scans yet</h2>
            <p className="text-sm m-0 max-w-[260px] mx-auto" style={{ color: 'var(--ink-muted)' }}>
              Checked labels stay on this device for quick offline access.
            </p>
          </div>
          {onScan && (
            <button
              type="button"
              onClick={onScan}
              className="w-full h-11 rounded-[10px] font-semibold text-sm text-white inline-flex items-center justify-center gap-2 hover:brightness-95 transition-colors cursor-pointer"
              style={{ background: 'var(--brand)' }}
            >
              <ScanBarcode size={16} strokeWidth={2} />
              Scan a barcode
            </button>
          )}
        </section>
      ) : (
        <ul className="space-y-2 list-none p-0 m-0">
          {entries.map((entry) => {
            const score = normalizeNutriscore(entry.product?.nutriscore_grade)
            const nova = normalizeNova(entry.product?.nova_group)
            const title = resolveProductName(entry.product) || entry.product?.product_name || entry.code
            return (
              <li key={entry.code} className="hairline-card overflow-hidden flex items-stretch">
                <button
                  type="button"
                  onClick={() => onSelect(entry.product)}
                  className="flex-1 min-w-0 flex items-center gap-3 p-3.5 text-left hover:bg-[var(--bg)] transition-colors cursor-pointer"
                >
                  <span
                    className="w-9 h-9 rounded-[8px] grid place-items-center text-sm font-bold shrink-0"
                    style={{
                      background: score.grade ? score.color : 'var(--bg-sunk)',
                      color: score.grade === 'c' ? '#2B2118' : score.grade ? '#FFFFFF' : 'var(--ink-muted)',
                      border: '1px solid var(--border)',
                    }}
                    aria-label={score.grade ? `Nutri-Score ${score.label}` : 'Unrated'}
                  >
                    {score.label}
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold truncate m-0" style={{ color: 'var(--ink)' }}>
                      {title}
                    </p>
                    <p className="text-xs truncate m-0 mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                      {[
                        entry.product?.brands,
                        entry.product?.quantity,
                        nova.group ? nova.shortLabel : null,
                        formatRelativeTime(entry.scannedAt),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onRemove(entry.code)}
                  aria-label={`Remove ${title} from history`}
                  className="px-3 grid place-items-center border-l hover:bg-[var(--bg-sunk)] transition-colors cursor-pointer"
                  style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
                >
                  <X size={15} />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
