import { describe, expect, it, vi } from 'vitest'
import {
  FOUND_TTL_MS,
  NOT_FOUND_TTL_MS,
  compactTags,
  rowToProduct,
  sanitizeImageUrl,
  sanitizeNovaGroup,
  sanitizeNutriments,
  sanitizeNutriscore,
  sanitizeProductPayload,
} from './nutritionCache.js'

describe('api/_lib/nutritionCache', () => {
  it('uses 30-day TTL for found products and 7-day TTL for negative hits', () => {
    expect(FOUND_TTL_MS).toBe(30 * 24 * 60 * 60 * 1000)
    expect(NOT_FOUND_TTL_MS).toBe(7 * 24 * 60 * 60 * 1000)
  })

  it('prefers English tags, lowercases, deduplicates, and caps tag arrays', () => {
    const tags = compactTags(
      ['fr:yaourts', 'en:dairies', 'EN:DAIRIES', 'de:milch', 'en:yogurts', ''],
      3,
    )
    expect(tags).toEqual(['en:dairies', 'en:yogurts', 'fr:yaourts'])
  })

  it('validates Nutri-Score grades and NOVA groups strictly', () => {
    expect(sanitizeNutriscore('A')).toBe('a')
    expect(sanitizeNutriscore(' e ')).toBe('e')
    expect(sanitizeNutriscore('f')).toBeNull()
    expect(sanitizeNutriscore('unknown')).toBeNull()

    expect(sanitizeNovaGroup(1)).toBe(1)
    expect(sanitizeNovaGroup('4')).toBe(4)
    expect(sanitizeNovaGroup(0)).toBeNull()
    expect(sanitizeNovaGroup(5)).toBeNull()
    expect(sanitizeNovaGroup(2.5)).toBeNull()
    expect(sanitizeNovaGroup('')).toBeNull()
  })

  it('allows only HTTPS Open Food Facts image hosts', () => {
    expect(
      sanitizeImageUrl('https://images.openfoodfacts.org/images/products/123/front_en.jpg'),
    ).toBe('https://images.openfoodfacts.org/images/products/123/front_en.jpg')
    expect(sanitizeImageUrl('http://images.openfoodfacts.org/a.jpg')).toBeNull()
    expect(sanitizeImageUrl('https://evil.example.com/tracker.png')).toBeNull()
    expect(sanitizeImageUrl('javascript:alert(1)')).toBeNull()
  })

  it('sanitizes nutriments to finite allowed per-100g keys only', () => {
    const cleaned = sanitizeNutriments({
      'energy-kcal_100g': '245.6789',
      sugars_100g: 12.4,
      'saturated-fat_100g': -1,
      salt_100g: Number.NaN,
      proteins_100g: 8,
      fiber_100g: '',
      unknown_huge_blob: 'x'.repeat(10000),
    })
    expect(cleaned).toEqual({
      'energy-kcal_100g': 245.679,
      sugars_100g: 12.4,
      proteins_100g: 8,
    })
  })

  it('sanitizes product payloads and drops entries missing any name', () => {
    expect(sanitizeProductPayload({ brands: 'Acme' }, '12345678')).toBeNull()

    const out = sanitizeProductPayload(
      {
        product_name: ' Greek Yogurt ',
        brands: 'Fage',
        quantity: '500 g',
        nutriscore_grade: 'B',
        nova_group: 1,
        image_front_small_url: 'https://evil.example.com/pic.jpg',
        allergens_tags: ['en:milk', 'fr:lait'],
        additives_tags: ['en:e330'],
        nutriments: { sugars_100g: 3.8, salt_100g: 0.1 },
        ingredients_text: 'Milk, live cultures.',
      },
      '0123456789012',
    )

    expect(out).toMatchObject({
      code: '0123456789012',
      product_name: 'Greek Yogurt',
      brands: 'Fage',
      quantity: '500 g',
      image_front_small_url: null,
      nutriscore_grade: 'b',
      nova_group: 1,
      allergens_tags: ['en:milk', 'fr:lait'],
      additives_tags: ['en:e330'],
    })
  })

  it('maps stored cache rows back to safe API product objects', () => {
    expect(rowToProduct(null)).toBeNull()
    expect(rowToProduct({ code: '12345678', product_name: null })).toBeNull()
    expect(
      rowToProduct({
        code: '12345678',
        product_name: 'Rolled Oats',
        brands: 'Quaker',
        quantity: '1 kg',
        nutriscore_grade: 'a',
        nova_group: 1,
        nutriments: { fiber_100g: 10 },
      }),
    ).toMatchObject({
      code: '12345678',
      product_name: 'Rolled Oats',
      nutriscore_grade: 'a',
      nova_group: 1,
      nutriments: { fiber_100g: 10 },
    })
    vi.clearAllMocks()
  })
})
