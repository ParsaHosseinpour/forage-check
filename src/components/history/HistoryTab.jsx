import { Clock, Trash2, X } from 'lucide-react'
import { formatRelativeTime } from '../../lib/historyStore'
import { normalizeNutriscore, normalizeNova } from '../../lib/verdict'
import { resolveProductName } from '../../lib/productParser'

export default function HistoryTab({ entries, onSelect, onRemove, onClear }) {
  if (!entries.length) {
    return (
      <section className="hairline-card p-8 text-center space-y-2 fade-in">
        <span
          className="w-11 h-11 rounded-full grid place-items-center mx-auto mb-3 border"
          style={{ background: 'var(--bg-sunk)', borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
          aria-hidden="true"
        >
          <Clock size={20} strokeWidth={1.75} />
        </span>
        <h2 className="text-[22px]" style={{ color: 'var(--ink)' }}>No scans yet</h2>
        <p className="text-sm m-0 max-w-xs mx-auto" style={{ color: 'var(--ink-muted)' }}>
          Items you check are saved locally on this device so you can reopen labels anytime.
        </p>
      </section>
    )
  }

  return (
    <div className="space-y-4 fade-in">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-[28px]" style={{ color: 'var(--ink)' }}>History</h1>
          <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-muted)' }}>
            Stored only on this device ({entries.length})
          </p>
        </div>
        <button
          type="button"
          onClick={onClear}
          className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-[8px] border hover:bg-[var(--bg-sunk)] cursor-pointer"
          style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)', background: 'var(--surface)' }}
        >
          <Trash2 size={13} />
          Clear
        </button>
      </div>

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
                className="px-3 grid place-items-center border-l hover:bg-[var(--bg-sunk)] cursor-pointer"
                style={{ borderColor: 'var(--border)', color: 'var(--ink-muted)' }}
              >
                <X size={15} />
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
