import { Camera, Clock, Trash2, X } from 'lucide-react'
import { formatRelativeTime } from '../../lib/historyStore'
import { normalizeNova } from '../../lib/verdict'
import { resolveProductName } from '../../lib/productParser'
import PageBand from '../layout/PageBand'
import Button from '../ui/Button'
import ProductThumb from '../ui/ProductThumb'

export default function HistoryTab({ entries, onSelect, onRemove, onClear, onTakePhoto }) {
  const subtitle = entries.length === 0
    ? null
    : `${entries.length} saved scan${entries.length !== 1 ? 's' : ''} on this device`

  return (
    <div className="fade-in">
      <PageBand
        bg="#EA6A8E"
        ink="#2B2118"
        title="History"
        subtitle={subtitle}
        actions={
          entries.length > 0 ? (
            <Button type="button" variant="secondary" size="sm" onClick={onClear}>
              <Trash2 size={14} strokeWidth={2.2} />
              Clear all
            </Button>
          ) : null
        }
      />

      <div className="max-w-lg mx-auto px-4 pt-6">
        {!entries.length ? (
          <div className="py-10 text-center space-y-4">
            <Clock
              size={34}
              strokeWidth={1.6}
              className="mx-auto"
              style={{ color: 'var(--ink-muted)' }}
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h2 className="text-[24px]" style={{ color: 'var(--ink)' }}>
                No scans yet
              </h2>
              <p className="text-sm m-0 max-w-[260px] mx-auto" style={{ color: 'var(--ink-muted)' }}>
                Labels you check stay in this browser for quick offline access.
              </p>
            </div>
            {onTakePhoto && (
              <div className="pt-1">
                <Button type="button" variant="primary" onClick={onTakePhoto}>
                  <Camera size={16} strokeWidth={2.2} />
                  Take a photo
                </Button>
              </div>
            )}
          </div>
        ) : (
          <ul className="list-none p-0 m-0 border-t" style={{ borderColor: 'var(--border)' }}>
            {entries.map((entry) => {
              const nova = normalizeNova(entry.product?.nova_group)
              const title = resolveProductName(entry.product) || entry.product?.product_name || entry.code
              const rawBrand = String(entry.product?.brands ?? '').trim()
              const brandDistinct = rawBrand && rawBrand.toLowerCase() !== title.toLowerCase() ? rawBrand : ''
              const timestamp = formatRelativeTime(entry.scannedAt)
              const meta = [
                brandDistinct,
                entry.product?.quantity,
                nova.group ? nova.shortLabel : null,
                entry.addedToForage ? 'In Forage' : null,
              ]
                .filter(Boolean)
                .join(' · ')

              return (
                <li
                  key={entry.code}
                  className="flex items-stretch border-b"
                  style={{ borderColor: 'var(--border)' }}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(entry.product)}
                    className="flex-1 min-w-0 flex items-center gap-3.5 py-3 px-1 text-left hover:bg-[var(--bg-sunk)]/60 transition-colors cursor-pointer"
                  >
                    <ProductThumb entry={entry} size={48} />

                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-[15px] font-semibold truncate m-0 flex-1 min-w-0" style={{ color: 'var(--ink)' }}>
                          {title}
                        </p>
                        {timestamp && (
                          <span
                            className="text-[11px] font-medium shrink-0 whitespace-nowrap tabular-nums"
                            style={{ color: 'var(--ink-muted)' }}
                          >
                            {timestamp}
                          </span>
                        )}
                      </div>
                      {meta && (
                        <p className="text-xs truncate m-0 mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                          {meta}
                        </p>
                      )}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onRemove(entry.code)}
                    aria-label={`Remove ${title} from history`}
                    className="px-3 grid place-items-center hover:bg-[var(--bg-sunk)] transition-colors cursor-pointer"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    <X size={16} />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
