import { describe, expect, it } from 'vitest'
import {
  clearHistory,
  formatRelativeTime,
  markHistoryAddedToForage,
  readHistory,
  recordHistoryEntry,
  removeHistoryEntry,
} from './historyStore.js'

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: (k) => map.delete(k),
  }
}

describe('historyStore', () => {
  it('records, deduplicates, caps at 50, removes, and clears entries', () => {
    const storage = createMemoryStorage()
    recordHistoryEntry({ code: '11111111', product_name: 'Item A' }, { storage, now: 1000 })
    recordHistoryEntry({ code: '22222222', product_name: 'Item B' }, { storage, now: 2000 })
    recordHistoryEntry({ code: '11111111', product_name: 'Item A updated' }, { storage, now: 3000 })

    const entries = readHistory(storage)
    expect(entries).toHaveLength(2)
    expect(entries[0].code).toBe('11111111')
    expect(entries[0].product.product_name).toBe('Item A updated')

    for (let i = 0; i < 60; i++) {
      recordHistoryEntry({ code: String(10000000 + i), product_name: `Item ${i}` }, { storage, now: 4000 + i })
    }
    expect(readHistory(storage)).toHaveLength(50)

    removeHistoryEntry('10000059', storage)
    expect(readHistory(storage)).toHaveLength(49)

    clearHistory(storage)
    expect(readHistory(storage)).toEqual([])
  })

  it('stores only allowlisted OFF image URLs and preserves addedToForage across re-scans', () => {
    const storage = createMemoryStorage()
    recordHistoryEntry(
      {
        code: '3017620422003',
        product_name: 'Nutella',
        image_front_small_url: 'https://images.openfoodfacts.org/images/products/301/front_en.jpg',
      },
      { storage, now: 1000 },
    )
    recordHistoryEntry(
      {
        code: '99999999',
        product_name: 'Bad Host',
        image_front_small_url: 'https://evil.example.com/pixel.png',
      },
      { storage, now: 2000 },
    )

    let entries = readHistory(storage)
    expect(entries.find((e) => e.code === '3017620422003')?.imageUrl).toBe(
      'https://images.openfoodfacts.org/images/products/301/front_en.jpg',
    )
    expect(entries.find((e) => e.code === '99999999')?.imageUrl).toBeUndefined()

    markHistoryAddedToForage('3017620422003', { storage, now: 3000 })
    recordHistoryEntry({ code: '3017620422003', product_name: 'Nutella' }, { storage, now: 4000 })
    entries = readHistory(storage)
    expect(entries.find((e) => e.code === '3017620422003')?.addedToForage).toBe(true)
    expect(entries.find((e) => e.code === '3017620422003')?.imageUrl).toBe(
      'https://images.openfoodfacts.org/images/products/301/front_en.jpg',
    )
  })

  it('handles legacy entries missing imageUrl and addedToForage gracefully', () => {
    const storage = createMemoryStorage()
    storage.setItem(
      'forage-check:v1:history',
      JSON.stringify([
        {
          code: '12345678',
          scannedAt: '2026-12-01T00:00:00Z',
          product: {
            code: '12345678',
            product_name: 'Legacy Oats',
            image_front_small_url: 'https://images.openfoodfacts.org/oats.jpg',
          },
        },
      ]),
    )
    const entries = readHistory(storage)
    expect(entries[0].imageUrl).toBe('https://images.openfoodfacts.org/oats.jpg')
    expect(entries[0].addedToForage).toBe(false)
  })

  it('survives corrupt JSON in storage gracefully', () => {
    const storage = createMemoryStorage()
    storage.setItem('forage-check:v1:history', '{not valid json')
    expect(readHistory(storage)).toEqual([])
  })

  it('formats relative timestamps concisely', () => {
    const base = Date.parse('2026-12-27T12:00:00Z')
    expect(formatRelativeTime('2026-12-27T11:59:45Z', base)).toBe('Just now')
    expect(formatRelativeTime('2026-12-27T11:45:00Z', base)).toBe('15m ago')
    expect(formatRelativeTime('2026-12-27T09:00:00Z', base)).toBe('3h ago')
    expect(formatRelativeTime('2026-12-26T12:00:00Z', base)).toBe('Yesterday')
  })
})
