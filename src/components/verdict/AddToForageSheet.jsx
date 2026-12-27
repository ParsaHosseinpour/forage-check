import { useEffect, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { CATEGORIES, UNITS } from '../../lib/constants'
import { buildFridgeInsertPayload, toFridgeDraft } from '../../lib/productParser'
import { insertFridgeItem } from '../../lib/supabase'

export default function AddToForageSheet({ product, userId, onClose, onSaved }) {
  const [draft, setDraft] = useState(() => toFridgeDraft(product))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose, saving])

  const updateField = (field) => (e) => {
    setDraft((prev) => ({ ...prev, [field]: e.target.value }))
    if (error) setError('')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    let payload
    try {
      payload = buildFridgeInsertPayload(draft, userId)
    } catch (err) {
      setError(err.message)
      return
    }

    setSaving(true)
    try {
      const { data, error: dbError } = await insertFridgeItem(payload)
      if (dbError) throw new Error(dbError.message || 'Could not save item to Forage.')
      onSaved(data || payload)
    } catch (err) {
      setError(err?.message || 'Could not save item to Forage. Please try again.')
      setSaving(false)
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-forage-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ background: 'rgba(43, 33, 24, 0.45)' }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose()
      }}
    >
      <div
        className="sheet-enter w-full sm:max-w-md rounded-t-[18px] sm:rounded-[16px] border p-5 space-y-4 max-h-[92vh] overflow-y-auto"
        style={{
          background: 'var(--bg)',
          borderColor: 'var(--border)',
          paddingBottom: 'calc(1.25rem + env(safe-area-inset-bottom, 0px))',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="add-forage-title" className="text-[24px]" style={{ color: 'var(--ink)' }}>
              Add to Forage
            </h2>
            <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-muted)' }}>
              Saves directly into your Forage Fridge.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
            className="w-9 h-9 rounded-full grid place-items-center hover:bg-[var(--bg-sunk)] cursor-pointer"
            style={{ color: 'var(--ink-muted)' }}
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="forage-name" className="block text-sm font-semibold mb-1.5" style={{ color: 'var(--ink)' }}>
              Item name *
            </label>
            <input
              id="forage-name"
              type="text"
              required
              autoFocus
              value={draft.name}
              onChange={updateField('name')}
              className="w-full px-3.5 py-2.5 rounded-[10px] border text-[15px] outline-none focus:border-[var(--ink)]"
              style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="forage-qty" className="block text-sm font-semibold mb-1.5" style={{ color: 'var(--ink)' }}>
                Quantity
              </label>
              <input
                id="forage-qty"
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                placeholder="e.g. 500"
                value={draft.quantity}
                onChange={updateField('quantity')}
                className="w-full px-3.5 py-2.5 rounded-[10px] border text-[15px] outline-none focus:border-[var(--ink)]"
                style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
              />
            </div>

            <div>
              <label htmlFor="forage-unit" className="block text-sm font-semibold mb-1.5" style={{ color: 'var(--ink)' }}>
                Unit
              </label>
              <select
                id="forage-unit"
                value={draft.unit}
                onChange={updateField('unit')}
                className="w-full px-3.5 py-2.5 rounded-[10px] border text-[15px] outline-none focus:border-[var(--ink)] cursor-pointer"
                style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
              >
                {UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u || '—'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="forage-category" className="block text-sm font-semibold mb-1.5" style={{ color: 'var(--ink)' }}>
                Category
              </label>
              <select
                id="forage-category"
                value={draft.category}
                onChange={updateField('category')}
                className="w-full px-3.5 py-2.5 rounded-[10px] border text-[15px] outline-none focus:border-[var(--ink)] cursor-pointer"
                style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="forage-expiry" className="block text-sm font-semibold mb-1.5" style={{ color: 'var(--ink)' }}>
                Use by (optional)
              </label>
              <input
                id="forage-expiry"
                type="date"
                value={draft.expires_on}
                onChange={updateField('expires_on')}
                className="w-full px-3.5 py-2.5 rounded-[10px] border text-[15px] outline-none focus:border-[var(--ink)]"
                style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
              />
            </div>
          </div>

          {error && (
            <p
              role="alert"
              className="text-sm px-3.5 py-2.5 rounded-[10px] border m-0"
              style={{ background: 'var(--danger-tint)', borderColor: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              {error}
            </p>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 h-11 rounded-[10px] font-semibold text-[15px] text-white inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              style={{ background: 'var(--brand)' }}
            >
              {saving ? <span className="spinner" /> : <Plus size={17} strokeWidth={2.25} />}
              Save to Fridge
            </button>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 h-11 rounded-[10px] border font-medium text-sm cursor-pointer hover:bg-[var(--bg-sunk)]"
              style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--ink)' }}
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
