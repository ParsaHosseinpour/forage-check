import { describe, expect, it } from 'vitest'
import {
  buildFridgeInsertPayload,
  mapCategoryFromTags,
  normalizeQuantityString,
  parseQuantityAndUnit,
  resolveProductName,
  toFridgeDraft,
  validateBarcode,
} from './productParser.js'

describe('productParser', () => {
  it('validates 8 to 14 digit barcodes and strips spaces/hyphens', () => {
    expect(validateBarcode('3017 6204-22003')).toBe('3017620422003')
    expect(validateBarcode('12345678')).toBe('12345678')
    expect(validateBarcode('1234567')).toBeNull()
    expect(validateBarcode('123456789012345')).toBeNull()
    expect(validateBarcode('30176abc')).toBeNull()
  })

  it('normalizes multipack and estimated quantity strings', () => {
    expect(normalizeQuantityString('6 x 330 ml')).toBe('1980 ml')
    expect(normalizeQuantityString('400 g (14 oz) e')).toBe('400 g')
    expect(parseQuantityAndUnit('1 l')).toEqual({ quantity: '1', unit: 'L' })
    expect(parseQuantityAndUnit('33 cl')).toEqual({ quantity: '330', unit: 'ml' })
    expect(parseQuantityAndUnit('500 g')).toEqual({ quantity: '500', unit: 'g' })
  })

  it('picks clearer names when product_name is a terse flavor word', () => {
    expect(
      resolveProductName({ product_name: 'Orange', categories_tags: ['en:orange-juices'] }),
    ).toBe('Orange juice')
    expect(
      resolveProductName({ product_name: 'Vanilla', product_name_en: 'Vanilla yogurt' }),
    ).toBe('Vanilla yogurt')
  })

  it('maps OFF categories accurately', () => {
    expect(mapCategoryFromTags(['en:dairies', 'en:yogurts'], 'Skyr')).toBe('dairy')
    expect(mapCategoryFromTags(['en:beverages', 'en:sodas'], 'Fizz')).toBe('other')
    expect(mapCategoryFromTags([], 'Chicken breast')).toBe('protein')
  })

  it('builds editable drafts and exact fridge_items insert payloads using expires_on', () => {
    const draft = toFridgeDraft({
      product_name: 'Organic Whole Milk',
      quantity: '1 L',
      categories_tags: ['en:milks'],
    })
    expect(draft).toEqual({
      name: 'Whole Milk',
      quantity: '1',
      unit: 'L',
      category: 'dairy',
      expires_on: '',
    })

    const payload = buildFridgeInsertPayload(
      { ...draft, expires_on: '2027-01-05' },
      'user-uuid-1',
    )
    expect(payload).toEqual({
      user_id: 'user-uuid-1',
      name: 'Whole Milk',
      quantity: 1000,
      unit: 'ml',
      category: 'dairy',
      expires_on: '2027-01-05',
    })
    expect(payload).not.toHaveProperty('expiry_date')
  })

  it('clears unit to null when quantity is blank or zero', () => {
    expect(buildFridgeInsertPayload({ name: 'Oats', quantity: '', unit: 'g' }, 'u1')).toMatchObject({
      quantity: null,
      unit: null,
    })
    expect(buildFridgeInsertPayload({ name: 'Oats', quantity: 0, unit: 'ml' }, 'u1')).toMatchObject({
      quantity: null,
      unit: null,
    })
  })

  it('rejects empty/oversized names, missing user IDs, invalid dates, units, and out-of-range quantities', () => {
    expect(() => buildFridgeInsertPayload({ name: '   ' }, 'u1')).toThrow()
    expect(() => buildFridgeInsertPayload({ name: 'a'.repeat(201) }, 'u1')).toThrow()
    expect(() => buildFridgeInsertPayload({ name: 'Oats' }, '')).toThrow()
    expect(() => buildFridgeInsertPayload({ name: 'Oats', quantity: -5 }, 'u1')).toThrow()
    expect(() => buildFridgeInsertPayload({ name: 'Oats', quantity: 100001 }, 'u1')).toThrow()
    expect(() => buildFridgeInsertPayload({ name: 'Oats', quantity: 1, unit: 'buckets' }, 'u1')).toThrow()
    expect(() => buildFridgeInsertPayload({ name: 'Oats', expires_on: '01/05/2027' }, 'u1')).toThrow()
    expect(() => buildFridgeInsertPayload({ name: 'Oats', expires_on: '2027-02-30' }, 'u1')).toThrow()
  })
})
