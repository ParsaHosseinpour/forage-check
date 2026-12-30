import { describe, expect, it } from 'vitest'
import {
  clearHistory,
  formatRelativeTime,
  getHistoryStorageKey,
  markHistoryAddedToForage,
  readHistory,
  recordHistoryEntry,
  removeHistoryEntry,
} from './historyStore.js'

function createMemoryStorage() {
  const map = new Map()
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v)
    },
    removeItem: (k) => map.delete(k),
  }
}

describe('historyStore', () => {
  it('scopes history strictly per userId with no shared global fallback', () => {
    const storage = createMemoryStorage()
    storage.setItem(
      'forage-check:v1:history',
      JSON.stringify([{ code: '99999999', scannedAt: '2026-12-01T00:00:00Z', product: { code: '99999999', product_name: 'Global Item' } }]),
    )

    expect(getHistoryStorageKey('')).toBeNull()
    expect(readHistory('', storage)).toEqual([])
    expect(readHistory('user-a', storage)).toEqual([])
    expect(recordHistoryEntry({ code: '11111111', product_name: 'No User' }, { storage }).ok).toBe(false)

    const savedA = recordHistoryEntry(
      { code: '11111111', product_name: 'User A Oats' },
      { userId: 'user-a', storage, now: 1000 },
    )
    const savedB = recordHistoryEntry(
      { code: '22222222', product_name: 'User B Milk' },
      { userId: 'user-b', storage, now: 2000 },
    )

    expect(savedA.ok).toBe(true)
    expect(savedB.ok).toBe(true)
    expect(readHistory('user-a', storage).map((e) => e.code)).toEqual(['11111111'])
    expect(readHistory('user-b', storage).map((e) => e.code)).toEqual(['22222222'])
    expect(getHistoryStorageKey('user-a')).toBe('forage-check:v1:history:user-a')
  })

  it('records, deduplicates, caps at 50, removes, and clears entries', () => {
    const storage = createMemoryStorage()
    const userId = 'user-1'
    recordHistoryEntry({ code: '11111111', product_name: 'Item A' }, { userId, storage, now: 1000 })
    recordHistoryEntry({ code: '22222222', product_name: 'Item B' }, { userId, storage, now: 2000 })
    const dup = recordHistoryEntry(
      { code: '11111111', product_name: 'Item A updated' },
      { userId, storage, now: 3000 },
    )

    expect(dup.ok).toBe(true)
    const entries = readHistory(userId, storage)
    expect(entries).toHaveLength(2)
    expect(entries[0].code).toBe('11111111')
    expect(entries[0].product.product_name).toBe('Item A updated')

    for (let i = 0; i < 60; i++) {
      recordHistoryEntry(
        { code: String(10000000 + i), product_name: `Item ${i}` },
        { userId, storage, now: 4000 + i },
      )
    }
    expect(readHistory(userId, storage)).toHaveLength(50)

    const removed = removeHistoryEntry('10000059', { userId, storage })
    expect(removed.ok).toBe(true)
    expect(removed.entries).toHaveLength(49)

    const cleared = clearHistory({ userId, storage })
    expect(cleared).toEqual({ ok: true, entries: [] })
    expect(readHistory(userId, storage)).toEqual([])
  })

  it('prunes oldest half and retries once on QuotaExceededError', () => {
    const storage = createMemoryStorage()
    const userId = 'user-quota'
    for (let i = 0; i < 6; i++) {
      recordHistoryEntry(
        { code: String(10000000 + i), product_name: `Item ${i}` },
        { userId, storage, now: 1000 + i },
      )
    }

    let firstWrite = true
    const quotaStorage = {
      getItem: (k) => storage.getItem(k),
      setItem: (k, v) => {
        if (firstWrite) {
          firstWrite = false
          const err = new Error('Quota exceeded')
          err.name = 'QuotaExceededError'
          throw err
        }
        storage.setItem(k, v)
      },
      removeItem: (k) => storage.removeItem(k),
    }

    const res = recordHistoryEntry(
      { code: '99999999', product_name: 'Newest' },
      { userId, storage: quotaStorage, now: 9000 },
    )
    expect(res.ok).toBe(true)
    expect(res.pruned).toBe(true)
    expect(res.entries).toHaveLength(3)
    expect(res.entries[0].code).toBe('99999999')
  })

  it('stores only allowlisted OFF image URLs and preserves addedToForage across re-scans', () => {
    const storage = createMemoryStorage()
    const userId = 'user-img'
    recordHistoryEntry(
      {
        code: '3017620422003',
        product_name: 'Nutella',
        image_front_small_url: 'https://images.openfoodfacts.org/images/products/301/front_en.jpg',
      },
      { userId, storage, now: 1000 },
    )
    recordHistoryEntry(
      {
        code: '99999999',
        product_name: 'Bad Host',
        image_front_small_url: 'https://evil.example.com/pixel.png',
      },
      { userId, storage, now: 2000 },
    )

    let entries = readHistory(userId, storage)
    expect(entries.find((e) => e.code === '3017620422003')?.imageUrl).toBe(
      'https://images.openfoodfacts.org/images/products/301/front_en.jpg',
    )
    expect(entries.find((e) => e.code === '99999999')?.imageUrl).toBeUndefined()

    const marked = markHistoryAddedToForage('3017620422003', { userId, storage, now: 3000 })
    expect(marked.ok).toBe(true)
    recordHistoryEntry({ code: '3017620422003', product_name: 'Nutella' }, { userId, storage, now: 4000 })
    entries = readHistory(userId, storage)
    expect(entries.find((e) => e.code === '3017620422003')?.addedToForage).toBe(true)
    expect(entries.find((e) => e.code === '3017620422003')?.imageUrl).toBe(
      'https://images.openfoodfacts.org/images/products/301/front_en.jpg',
    )
  })

  it('handles legacy entries missing imageUrl and addedToForage gracefully', () => {
    const storage = createMemoryStorage()
    const userId = 'user-legacy'
    storage.setItem(
      getHistoryStorageKey(userId),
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
    const entries = readHistory(userId, storage)
    expect(entries[0].imageUrl).toBe('https://images.openfoodfacts.org/oats.jpg')
    expect(entries[0].addedToForage).toBe(false)
  })

  it('survives corrupt JSON in storage gracefully', () => {
    const storage = createMemoryStorage()
    const userId = 'user-corrupt'
    storage.setItem(getHistoryStorageKey(userId), '{not valid json')
    expect(readHistory(userId, storage)).toEqual([])
  })

  it('formats relative timestamps concisely', () => {
    const base = Date.parse('2026-12-27T12:00:00Z')
    expect(formatRelativeTime('2026-12-27T11:59:45Z', base)).toBe('Just now')
    expect(formatRelativeTime('2026-12-27T11:45:00Z', base)).toBe('15m ago')
    expect(formatRelativeTime('2026-12-27T09:00:00Z', base)).toBe('3h ago')
    expect(formatRelativeTime('2026-12-26T12:00:00Z', base)).toBe('Yesterday')
  })
})
