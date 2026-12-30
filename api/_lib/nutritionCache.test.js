import { describe, expect, it, vi } from 'vitest'
import {
  FOUND_TTL_MS,
  NOT_FOUND_TTL_MS,
  compactTags,
  createNutritionCacheClient,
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

  it('prefers English tags, lowercases, deduplicates, and caps raw and output tag arrays', () => {
    const tags = compactTags(
      ['fr:yaourts', 'en:dairies', 'EN:DAIRIES', 'de:milch', 'en:yogurts', ''],
      3,
    )
    expect(tags).toEqual(['en:dairies', 'en:yogurts', 'fr:yaourts'])

    const huge = Array.from({ length: 500 }, (_, i) => (i < 400 ? `de:tag-${i}` : `en:late-${i}`))
    expect(compactTags(huge, 3)).toEqual(['de:tag-0', 'de:tag-1', 'de:tag-2'])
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

  it('allows only clean HTTPS Open Food Facts image hosts without credentials or custom ports', () => {
    expect(
      sanitizeImageUrl('https://images.openfoodfacts.org/images/products/123/front_en.jpg'),
    ).toBe('https://images.openfoodfacts.org/images/products/123/front_en.jpg')
    expect(sanitizeImageUrl('http://images.openfoodfacts.org/a.jpg')).toBeNull()
    expect(sanitizeImageUrl('https://user:pass@images.openfoodfacts.org/a.jpg')).toBeNull()
    expect(sanitizeImageUrl('https://images.openfoodfacts.org:8443/a.jpg')).toBeNull()
    expect(sanitizeImageUrl('https://evil.example.com/tracker.png')).toBeNull()
    expect(sanitizeImageUrl('javascript:alert(1)')).toBeNull()
  })

  it('sanitizes nutriments with realistic bounds and preserves energy_unit', () => {
    const cleaned = sanitizeNutriments({
      'energy-kcal_100g': '245.6789',
      'energy-kj_100g': 5000,
      energy_100g: 1024,
      energy_unit: 'KCAL',
      sugars_100g: 12.4,
      fat_100g: 105,
      'saturated-fat_100g': -1,
      salt_100g: Number.NaN,
      proteins_100g: 8,
      fiber_100g: '',
      unknown_huge_blob: 'x'.repeat(10000),
    })
    expect(cleaned).toEqual({
      'energy-kcal_100g': 245.679,
      energy_100g: 1024,
      energy_unit: 'kcal',
      sugars_100g: 12.4,
      proteins_100g: 8,
    })

    expect(sanitizeNutriments({ 'energy-kcal_100g': 1500, energy_unit: 'watts' })).toEqual({})
  })

  it('forces fallbackCode and drops entries missing any name', () => {
    expect(sanitizeProductPayload({ brands: 'Acme' }, '12345678')).toBeNull()

    const out = sanitizeProductPayload(
      {
        code: '9999999999999',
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

  it('logs DB errors safely without throwing or returning stale data', async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const mockSupabase = {
      from: () => ({
        select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: { code: '57014', message: 'timeout' } }) }) }),
        upsert: async () => ({ error: { code: '42501', message: 'rls denied' } }),
      }),
      rpc: async () => ({ error: { code: 'XX000', message: 'rpc fail' } }),
    }
    const client = createNutritionCacheClient({
      createClientImpl: () => mockSupabase,
      config: { url: 'https://example.supabase.co', serviceKey: 'service-key', configured: true },
      random: () => 0.99,
    })

    expect(await client.read('12345678')).toBeNull()
    await client.writeFound('12345678', { product_name: 'Milk' }, FOUND_TTL_MS)
    await client.writeNotFound('87654321', NOT_FOUND_TTL_MS)
    await client.touchHit('12345678')

    expect(errorSpy).toHaveBeenCalledTimes(4)
    expect(errorSpy.mock.calls[0][1]).toBe('57014')
    errorSpy.mockRestore()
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
  })
})
