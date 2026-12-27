import { describe, expect, it } from 'vitest'
import { computeScanStats } from './scanStats.js'

describe('scanStats', () => {
  const NOW = Date.parse('2026-12-27T12:00:00Z')

  it('returns clean zeros for an empty history', () => {
    const stats = computeScanStats([], { now: NOW })
    expect(stats.total).toBe(0)
    expect(stats.thisMonth).toBe(0)
    expect(stats.addedToForage).toBe(0)
    expect(stats.nutriscore.ratedTotal).toBe(0)
    expect(stats.nova.ratedTotal).toBe(0)
    expect(stats.topFlags).toEqual([])
  })

  it('aggregates KPIs, Nutri-Score distribution, NOVA counts, and top recurring flags', () => {
    const entries = [
      {
        code: '3017620422003',
        scannedAt: '2026-12-20T10:00:00Z',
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
        addedToForage: false,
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
        addedToForage: true,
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
        product: {
          product_name: 'Unrated Item',
        },
      },
    ]

    const stats = computeScanStats(entries, { now: NOW, maxFlags: 4 })

    expect(stats.total).toBe(4)
    expect(stats.thisMonth).toBe(3)
    expect(stats.addedToForage).toBe(2)

    expect(stats.nutriscore.ratedTotal).toBe(3)
    expect(stats.nutriscore.counts).toEqual({ a: 1, b: 0, c: 0, d: 0, e: 2, unknown: 1 })
    expect(stats.nutriscore.segments.find((s) => s.grade === 'e')?.pct).toBeCloseTo(66.7, 1)

    expect(stats.nova.ratedTotal).toBe(3)
    expect(stats.nova.counts).toEqual({ 1: 1, 2: 0, 3: 0, 4: 2, unknown: 1 })

    expect(stats.topFlags).toHaveLength(4)
    expect(stats.topFlags[0]).toMatchObject({ id: 'low-salt', count: 3 })
    expect(stats.topFlags.map((f) => f.id)).toContain('high-sugar')
    expect(stats.topFlags.map((f) => f.id)).toContain('additives-listed')
  })

  it('ignores malformed entries safely without throwing', () => {
    const stats = computeScanStats([null, undefined, { code: '1' }, { scannedAt: 'bad-date', product: {} }], { now: NOW })
    expect(stats.total).toBe(1)
    expect(stats.thisMonth).toBe(0)
    expect(stats.nutriscore.counts.unknown).toBe(1)
    expect(stats.nova.counts.unknown).toBe(1)
  })
})
