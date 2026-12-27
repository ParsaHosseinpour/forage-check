import { describe, expect, it } from 'vitest'
import { computeScanStats } from './scanStats.js'

describe('scanStats', () => {
  const NOW = Date.parse('2026-12-27T12:00:00Z')

  it('returns clean zeros for an empty history or when nothing was added to Forage', () => {
    expect(computeScanStats([], { now: NOW })).toMatchObject({
      total: 0,
      thisMonth: 0,
      addedToForage: 0,
      topFlags: [],
    })

    const unadded = [
      {
        code: '5449000000996',
        scannedAt: '2026-12-26T10:00:00Z',
        addedToForage: false,
        product: { nutriscore_grade: 'e', nova_group: 4, nutriments: { sugars_100g: 12 } },
      },
    ]
    const stats = computeScanStats(unadded, { now: NOW })
    expect(stats.total).toBe(0)
    expect(stats.thisMonth).toBe(0)
    expect(stats.nutriscore.ratedTotal).toBe(0)
    expect(stats.nova.ratedTotal).toBe(0)
    expect(stats.topFlags).toEqual([])
  })

  it('aggregates stats strictly from items added to Forage and uses addedAt for thisMonth', () => {
    const entries = [
      {
        code: '3017620422003',
        scannedAt: '2026-11-20T10:00:00Z',
        addedAt: '2026-12-20T10:00:00Z',
        addedToForage: true,
        product: {
          nutriscore_grade: 'e',
          nova_group: 4,
          nutriments: { sugars_100g: 56.3, 'saturated-fat_100g': 10.6, salt_100g: 0.1 },
          additives_tags: ['en:e322'],
        },
      },
      {
        code: '5449000000996',
        scannedAt: '2026-12-26T10:00:00Z',
        addedToForage: false, // scanned only — must be ignored
        product: {
          quantity: '330 ml',
          categories_tags: ['en:sodas'],
          nutriscore_grade: 'e',
          nova_group: 4,
          nutriments: { sugars_100g: 12, 'saturated-fat_100g': 0, salt_100g: 0.02 },
          additives_tags: ['en:e150d', 'en:e338'],
        },
      },
      {
        code: '11111111',
        scannedAt: '2026-11-15T10:00:00Z',
        addedToForage: true, // falls back to scannedAt when addedAt missing
        product: {
          nutriscore_grade: 'a',
          nova_group: 1,
          nutriments: { sugars_100g: 1.2, 'saturated-fat_100g': 0.8, salt_100g: 0.05, fiber_100g: 10 },
          ingredients_text: 'Whole grain oats.',
          additives_tags: [],
        },
      },
      {
        code: '22222222',
        scannedAt: '2026-12-01T10:00:00Z',
        addedToForage: true,
        product: {
          product_name: 'Unrated Added Item',
        },
      },
    ]

    const stats = computeScanStats(entries, { now: NOW })

    expect(stats.total).toBe(3)
    expect(stats.thisMonth).toBe(2)
    expect(stats.addedToForage).toBe(3)

    expect(stats.nutriscore.ratedTotal).toBe(2)
    expect(stats.nutriscore.counts).toEqual({ a: 1, b: 0, c: 0, d: 0, e: 1, unknown: 1 })
    expect(stats.nutriscore.segments.find((s) => s.grade === 'e')?.pct).toBe(50)

    expect(stats.nova.ratedTotal).toBe(2)
    expect(stats.nova.counts).toEqual({ 1: 1, 2: 0, 3: 0, 4: 1, unknown: 1 })

    expect(stats.topFlags).toHaveLength(5)
    expect(stats.topFlags[0]).toMatchObject({ id: 'low-salt', count: 2 })
    // Unadded Coca-Cola must not contribute to additives-listed or high-sugar.
    expect(stats.topFlags.find((f) => f.id === 'additives-listed')?.count).toBe(1)
    expect(stats.topFlags.find((f) => f.id === 'high-sugar')?.count).toBe(1)
  })

  it('ignores malformed entries safely without throwing', () => {
    const stats = computeScanStats(
      [
        null,
        undefined,
        { code: '1', addedToForage: true },
        { scannedAt: 'bad-date', addedToForage: true, product: {} },
        { scannedAt: '2026-12-01T00:00:00Z', product: { nutriscore_grade: 'c' } },
      ],
      { now: NOW },
    )
    expect(stats.total).toBe(1)
    expect(stats.thisMonth).toBe(0)
    expect(stats.nutriscore.counts.unknown).toBe(1)
    expect(stats.nova.counts.unknown).toBe(1)
  })
})
