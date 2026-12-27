import { describe, expect, it } from 'vitest'
import {
  buildProductSummary,
  formatAdditives,
  formatAllergens,
  getFactualFlags,
  getNutrientRows,
  isDrinkProduct,
  normalizeNova,
  normalizeNutriscore,
} from './verdict.js'

describe('verdict formatter', () => {
  it('normalizes Nutri-Score and NOVA safely for missing or invalid inputs', () => {
    expect(normalizeNutriscore('B')).toMatchObject({ grade: 'b', label: 'B' })
    expect(normalizeNutriscore(null)).toMatchObject({ grade: null, label: '—' })
    expect(normalizeNutriscore('Z')).toMatchObject({ grade: null, label: '—' })

    expect(normalizeNova(4)).toMatchObject({ group: 4, shortLabel: 'NOVA 4', tone: 'warn' })
    expect(normalizeNova(undefined)).toMatchObject({ group: null, shortLabel: 'NOVA —', tone: 'neutral' })
  })

  it('detects drinks from categories_tags or liquid quantities', () => {
    expect(isDrinkProduct({ categories_tags: ['en:orange-juices'] })).toBe(true)
    expect(isDrinkProduct({ quantity: '330 ml' })).toBe(true)
    expect(isDrinkProduct({ quantity: '500 g', categories_tags: ['en:yogurts'] })).toBe(false)
  })

  it('formats nutrient grid with sodium->salt fallback and never emits NaN or undefined', () => {
    const rows = getNutrientRows({
      nutriments: {
        energy_100g: 418.4,
        sodium_100g: 0.4,
        sugars_100g: 'bad-value',
      },
    })
    expect(rows.find((r) => r.key === 'calories')?.display).toBe('100 kcal')
    expect(rows.find((r) => r.key === 'salt')?.label).toBe('Salt (est.)')
    expect(rows.find((r) => r.key === 'salt')?.display).toBe('1 g')
    expect(rows.find((r) => r.key === 'sugars')?.display).toBe('—')
    expect(rows.find((r) => r.key === 'fiber')?.display).toBe('—')
  })

  it('applies solid vs drink factual threshold flags accurately', () => {
    const sodaFlags = getFactualFlags({
      quantity: '330 ml',
      categories_tags: ['en:sodas'],
      nutriments: { sugars_100g: 12, 'saturated-fat_100g': 0, salt_100g: 0.02 },
      additives_tags: ['en:e150d', 'en:e338'],
    })
    expect(sodaFlags.map((f) => f.id)).toEqual([
      'high-sugar',
      'low-sat-fat',
      'low-salt',
      'additives-listed',
    ])

    const oatsFlags = getFactualFlags({
      quantity: '500 g',
      nutriments: { sugars_100g: 1.2, 'saturated-fat_100g': 1.1, salt_100g: 0.01, fiber_100g: 10, proteins_100g: 13 },
      ingredients_text: 'Whole grain rolled oats.',
      additives_tags: [],
    })
    expect(oatsFlags.map((f) => f.id)).toEqual([
      'low-sugar',
      'low-sat-fat',
      'low-salt',
      'high-fiber',
      'high-protein',
      'no-additives-listed',
    ])
  })

  it('cleans allergens and additives tags nicely', () => {
    expect(formatAllergens(['fr:lait', 'en:milk', 'en:soybeans'])).toEqual(['Milk', 'Soybeans'])
    expect(formatAdditives(['en:e322i', 'E330', 'en:e322i'])).toEqual(['E322i', 'E330'])
  })

  it('builds a full summary cleanly even from a bare partial object', () => {
    const summary = buildProductSummary({ code: '12345678', product_name: 'Plain Crackers' })
    expect(summary.displayName).toBe('Plain Crackers')
    expect(summary.basisLabel).toBe('Per 100 g')
    expect(summary.nutriscore.grade).toBeNull()
    expect(summary.nova.group).toBeNull()
    expect(summary.allergens).toEqual([])
    expect(summary.flags).toEqual([])
    expect(summary.ingredientsText).toBeNull()
  })
})
