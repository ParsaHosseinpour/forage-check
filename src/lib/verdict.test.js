import { describe, expect, it } from 'vitest'
import {
  buildProductSummary,
  extractEnergyKcal,
  formatAdditives,
  formatAllergens,
  getFactualFlags,
  getNutrientRows,
  isDrinkProduct,
  normalizeNova,
  normalizeNutriscore,
  sanitizeImageUrl,
} from './verdict.js'

describe('verdict formatter', () => {
  it('normalizes Nutri-Score and NOVA safely with AA-contrasting B ink', () => {
    expect(normalizeNutriscore('B')).toMatchObject({ grade: 'b', label: 'B', text: '#2B2118' })
    expect(normalizeNutriscore(null)).toMatchObject({ grade: null, label: '—' })
    expect(normalizeNutriscore('Z')).toMatchObject({ grade: null, label: '—' })

    expect(normalizeNova(4)).toMatchObject({ group: 4, shortLabel: 'NOVA 4', tone: 'warn' })
    expect(normalizeNova(undefined)).toMatchObject({ group: null, shortLabel: 'NOVA —', tone: 'neutral' })
  })

  it('detects drinks while excluding non-drink volume items', () => {
    expect(isDrinkProduct({ categories_tags: ['en:orange-juices'] })).toBe(true)
    expect(isDrinkProduct({ quantity: '330 ml' })).toBe(true)
    expect(isDrinkProduct({ quantity: '500 g', categories_tags: ['en:yogurts'] })).toBe(false)

    expect(isDrinkProduct({ product_name: 'Extra Virgin Olive Oil', quantity: '750 ml' })).toBe(false)
    expect(isDrinkProduct({ product_name: 'Vanilla Ice Cream', quantity: '1 L' })).toBe(false)
    expect(isDrinkProduct({ product_name: 'Raw Honey', quantity: '340 ml' })).toBe(false)
    expect(isDrinkProduct({ product_name: 'Tomato Soup', quantity: '500 ml' })).toBe(false)
    expect(isDrinkProduct({ product_name: 'Soy Sauce', quantity: '250 ml' })).toBe(false)
    expect(isDrinkProduct({ product_name: 'Mystery Tub', quantity: '500 ml', categories_tags: ['en:ice-creams'] })).toBe(false)
  })

  it('honors energy_unit before converting energy_100g from kJ', () => {
    expect(extractEnergyKcal({ energy_100g: 250, energy_unit: 'kcal' })).toBe(250)
    expect(extractEnergyKcal({ energy_100g: 418.4, energy_unit: 'kj' })).toBe(100)
    expect(extractEnergyKcal({ energy_100g: 418.4 })).toBe(100)
  })

  it('rejects credentials and custom ports in image URLs', () => {
    expect(sanitizeImageUrl('https://images.openfoodfacts.org/ok.jpg')).toBe('https://images.openfoodfacts.org/ok.jpg')
    expect(sanitizeImageUrl('https://user:pass@images.openfoodfacts.org/bad.jpg')).toBeNull()
    expect(sanitizeImageUrl('https://images.openfoodfacts.org:8443/bad.jpg')).toBeNull()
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
