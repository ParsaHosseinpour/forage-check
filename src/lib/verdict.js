import { resolveProductName } from './productParser.js'

const NUTRISCORE_META = {
  a: { grade: 'a', label: 'A', color: '#1E6B3E', tint: '#E6F2EA', ink: '#1E6B3E', text: '#FFFFFF' },
  b: { grade: 'b', label: 'B', color: '#6DA843', tint: '#EEF6E8', ink: '#3B6E24', text: '#2B2118' },
  c: { grade: 'c', label: 'C', color: '#FFD23F', tint: '#FFF5CC', ink: '#5C4600', text: '#2B2118' },
  d: { grade: 'd', label: 'D', color: '#F28A1E', tint: '#FDEBD7', ink: '#B85408', text: '#2B2118' },
  e: { grade: 'e', label: 'E', color: '#D8321F', tint: '#FCE8E6', ink: '#B3261E', text: '#FFFFFF' },
}

const NOVA_META = {
  1: { group: 1, shortLabel: 'NOVA 1', name: 'Unprocessed', label: 'Unprocessed or minimally processed', tone: 'good', color: '#1E6B3E' },
  2: { group: 2, shortLabel: 'NOVA 2', name: 'Culinary ingredient', label: 'Processed culinary ingredient', tone: 'good', color: '#FFD23F' },
  3: { group: 3, shortLabel: 'NOVA 3', name: 'Processed', label: 'Processed food', tone: 'moderate', color: '#F28A1E' },
  4: { group: 4, shortLabel: 'NOVA 4', name: 'Ultra-processed', label: 'Ultra-processed food', tone: 'warn', color: '#D8321F' },
}

const DRINK_TAG_RE = /^en:(?:.*-(?:beverages|drinks|juices|nectars|sodas|waters|milks|teas|coffees|smoothies|shakes)|beverages|waters|juices|nectars|sodas|soft-drinks|fruit-juices|plant-based-beverages|milks|teas|coffees|energy-drinks|sports-drinks)$/i
const NON_DRINK_TAG_RE = /^en:(?:ice-creams?|gelatos?|sorbets?|.*-oils?|oils?|olive-oils?|honeys?|syrups?|maple-syrups?|soups?|.*-soups?|sauces?|.*-sauces?|condiments?|salad-dressings?|dressings?|vinegars?|spreads?|.*-spreads?|jams?|yogurts?|yoghurts?|.*-yogurts?|.*-yoghurts?|frozen-desserts?|desserts?)$/i
const NON_DRINK_NAME_RE = /\b(?:ice cream|gelato|sorbet|olive oil|vegetable oil|coconut oil|sesame oil|oil|honey|maple syrup|syrup|soup|sauce|ketchup|mayo|mayonnaise|mustard|vinegar|yogurt|yoghurt|cream cheese|dressing|pesto|salsa|gravy|broth|stock|jam|spread)\b/i
const LIQUID_QTY_RE = /\b\d+(?:[.,]\d+)?\s*(?:ml|cl|l|litre|litres|liter|liters|fl\s*oz)\b/i

function toFiniteNumber(val) {
  if (val === null || val === undefined || val === '') return null
  const num = Number(val)
  return Number.isFinite(num) && num >= 0 ? num : null
}

function formatNumber(val, decimals = 1) {
  if (val === null || !Number.isFinite(val)) return '—'
  const rounded = Math.round(val * 10 ** decimals) / 10 ** decimals
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(decimals).replace(/\.0$/, '')
}

/** Normalize Nutri-Score grade (`a`..`e` or null). */
export function normalizeNutriscore(raw) {
  if (typeof raw !== 'string') return { grade: null, label: '—', color: '#E0DDD0', tint: '#EFEDE4', ink: '#6B6256' }
  const grade = raw.trim().toLowerCase()
  return NUTRISCORE_META[grade] ?? { grade: null, label: '—', color: '#E0DDD0', tint: '#EFEDE4', ink: '#6B6256' }
}

/** Normalize NOVA processing group (`1`..`4` or null). */
export function normalizeNova(raw) {
  if (raw === null || raw === undefined || raw === '') {
    return { group: null, shortLabel: 'NOVA —', name: 'Unavailable', label: 'Processing group unavailable', tone: 'neutral', color: '#EFEDE4' }
  }
  const group = Number(raw)
  if (!Number.isInteger(group)) {
    return { group: null, shortLabel: 'NOVA —', name: 'Unavailable', label: 'Processing group unavailable', tone: 'neutral', color: '#EFEDE4' }
  }
  return NOVA_META[group] ?? { group: null, shortLabel: 'NOVA —', name: 'Unavailable', label: 'Processing group unavailable', tone: 'neutral', color: '#EFEDE4' }
}

/** Detect beverages so objective sugar/fat/salt thresholds apply per 100 ml. */
export function isDrinkProduct(product) {
  const tags = Array.isArray(product?.categories_tags)
    ? product.categories_tags.map((t) => String(t || '').trim())
    : []
  const hasNonDrinkTag = tags.some((t) => NON_DRINK_TAG_RE.test(t))
  if (hasNonDrinkTag) return false

  if (tags.some((t) => DRINK_TAG_RE.test(t))) {
    return true
  }

  const nameBlob = [product?.product_name, product?.product_name_en, product?.generic_name]
    .filter((v) => typeof v === 'string')
    .join(' ')
  if (nameBlob && NON_DRINK_NAME_RE.test(nameBlob)) {
    return false
  }

  const qty = String(product?.quantity ?? '').trim()
  return LIQUID_QTY_RE.test(qty)
}

/** Resolve energy kcal per 100g/ml, honoring `energy_unit` before converting kJ. */
export function extractEnergyKcal(nutriments) {
  const kcal = toFiniteNumber(nutriments?.['energy-kcal_100g'])
  if (kcal !== null) return Math.round(kcal)

  const kjExplicit = toFiniteNumber(nutriments?.['energy-kj_100g'])
  if (kjExplicit !== null) return Math.round(kjExplicit / 4.184)

  const energy = toFiniteNumber(nutriments?.energy_100g)
  if (energy !== null) {
    const unit = typeof nutriments?.energy_unit === 'string'
      ? nutriments.energy_unit.trim().toLowerCase()
      : ''
    return unit === 'kcal' ? Math.round(energy) : Math.round(energy / 4.184)
  }

  return null
}

/** Resolve salt grams per 100g/ml, estimating from sodium * 2.5 when absent. */
export function extractSalt(nutriments) {
  const salt = toFiniteNumber(nutriments?.salt_100g)
  if (salt !== null) return { value: salt, derived: false }

  const sodium = toFiniteNumber(nutriments?.sodium_100g)
  if (sodium !== null) return { value: Math.round(sodium * 2.5 * 100) / 100, derived: true }

  return { value: null, derived: false }
}

/** Format the 6-cell objective nutrition grid (per 100g or 100ml). */
export function getNutrientRows(product) {
  const n = product?.nutriments && typeof product.nutriments === 'object' ? product.nutriments : {}
  const kcal = extractEnergyKcal(n)
  const sugars = toFiniteNumber(n.sugars_100g)
  const satFat = toFiniteNumber(n['saturated-fat_100g'])
  const { value: salt, derived: saltDerived } = extractSalt(n)
  const protein = toFiniteNumber(n.proteins_100g)
  const fiber = toFiniteNumber(n.fiber_100g)

  return [
    {
      key: 'calories',
      label: 'Calories',
      value: kcal,
      unit: 'kcal',
      display: kcal !== null ? `${formatNumber(kcal, 0)} kcal` : '—',
    },
    {
      key: 'sugars',
      label: 'Sugar',
      value: sugars,
      unit: 'g',
      display: sugars !== null ? `${formatNumber(sugars, 1)} g` : '—',
    },
    {
      key: 'saturatedFat',
      label: 'Sat. Fat',
      value: satFat,
      unit: 'g',
      display: satFat !== null ? `${formatNumber(satFat, 1)} g` : '—',
    },
    {
      key: 'salt',
      label: saltDerived ? 'Salt (est.)' : 'Salt',
      value: salt,
      unit: 'g',
      display: salt !== null ? `${formatNumber(salt, 2)} g` : '—',
    },
    {
      key: 'protein',
      label: 'Protein',
      value: protein,
      unit: 'g',
      display: protein !== null ? `${formatNumber(protein, 1)} g` : '—',
    },
    {
      key: 'fiber',
      label: 'Fiber',
      value: fiber,
      unit: 'g',
      display: fiber !== null ? `${formatNumber(fiber, 1)} g` : '—',
    },
  ]
}

/**
 * Clean localized Open Food Facts tags (e.g. `en:soybeans` -> `Soybeans`).
 * Prefers `en:*` tags when present so duplicate translations stay tidy.
 */
export function formatAllergens(tags) {
  if (!Array.isArray(tags) || tags.length === 0) return []
  const hasEn = tags.some((t) => String(t || '').trim().toLowerCase().startsWith('en:'))
  const source = hasEn
    ? tags.filter((t) => String(t || '').trim().toLowerCase().startsWith('en:'))
    : tags

  const seen = new Set()
  const out = []
  for (const raw of source) {
    const cleaned = String(raw || '')
      .trim()
      .replace(/^[a-z]{2}:/i, '')
      .replace(/[-_]+/g, ' ')
      .trim()
    if (!cleaned) continue
    const label = cleaned.charAt(0).toUpperCase() + cleaned.slice(1)
    const key = label.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(label)
  }
  return out
}

/** Clean Open Food Facts additive tags (e.g. `en:e322i` -> `E322i`). */
export function formatAdditives(tags) {
  if (!Array.isArray(tags) || tags.length === 0) return []
  const seen = new Set()
  const out = []
  for (const raw of tags) {
    const stripped = String(raw || '').trim().replace(/^[a-z]{2}:/i, '')
    if (!stripped) continue
    const formatted = /^e\d+[a-z]*$/i.test(stripped)
      ? `E${stripped.slice(1).toLowerCase()}`
      : stripped.replace(/[-_]+/g, ' ')
    const key = formatted.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(formatted)
  }
  return out
}

/**
 * Build objective factual label flags using UK FSA / EU reference thresholds
 * per 100g (foods) or 100ml (drinks). No medical advice or health verdicts.
 */
export function getFactualFlags(product) {
  const n = product?.nutriments && typeof product.nutriments === 'object' ? product.nutriments : {}
  const drink = isDrinkProduct(product)
  const unit = drink ? '100 ml' : '100 g'
  const flags = []

  const sugars = toFiniteNumber(n.sugars_100g)
  if (sugars !== null) {
    const high = drink ? 11.25 : 22.5
    const low = drink ? 2.5 : 5
    if (sugars > high) {
      flags.push({ id: 'high-sugar', label: 'High sugar', detail: `${formatNumber(sugars, 1)} g per ${unit}`, tone: 'warn' })
    } else if (sugars <= low) {
      flags.push({ id: 'low-sugar', label: 'Low sugar', detail: `${formatNumber(sugars, 1)} g per ${unit}`, tone: 'good' })
    } else {
      flags.push({ id: 'mod-sugar', label: 'Moderate sugar', detail: `${formatNumber(sugars, 1)} g per ${unit}`, tone: 'moderate' })
    }
  }

  const satFat = toFiniteNumber(n['saturated-fat_100g'])
  if (satFat !== null) {
    const high = drink ? 2.5 : 5
    const low = drink ? 0.75 : 1.5
    if (satFat > high) {
      flags.push({ id: 'high-sat-fat', label: 'High sat. fat', detail: `${formatNumber(satFat, 1)} g per ${unit}`, tone: 'warn' })
    } else if (satFat <= low) {
      flags.push({ id: 'low-sat-fat', label: 'Low sat. fat', detail: `${formatNumber(satFat, 1)} g per ${unit}`, tone: 'good' })
    } else {
      flags.push({ id: 'mod-sat-fat', label: 'Moderate sat. fat', detail: `${formatNumber(satFat, 1)} g per ${unit}`, tone: 'moderate' })
    }
  }

  const { value: salt } = extractSalt(n)
  if (salt !== null) {
    const high = drink ? 0.75 : 1.5
    const low = 0.3
    if (salt > high) {
      flags.push({ id: 'high-salt', label: 'High salt', detail: `${formatNumber(salt, 2)} g per ${unit}`, tone: 'warn' })
    } else if (salt <= low) {
      flags.push({ id: 'low-salt', label: 'Low salt', detail: `${formatNumber(salt, 2)} g per ${unit}`, tone: 'good' })
    } else {
      flags.push({ id: 'mod-salt', label: 'Moderate salt', detail: `${formatNumber(salt, 2)} g per ${unit}`, tone: 'moderate' })
    }
  }

  const fiber = toFiniteNumber(n.fiber_100g)
  if (fiber !== null && !drink) {
    if (fiber >= 6) {
      flags.push({ id: 'high-fiber', label: 'High fiber', detail: `${formatNumber(fiber, 1)} g per ${unit}`, tone: 'good' })
    } else if (fiber >= 3) {
      flags.push({ id: 'source-fiber', label: 'Source of fiber', detail: `${formatNumber(fiber, 1)} g per ${unit}`, tone: 'good' })
    }
  }

  const protein = toFiniteNumber(n.proteins_100g)
  if (protein !== null && !drink && protein >= 12) {
    flags.push({ id: 'high-protein', label: 'High protein', detail: `${formatNumber(protein, 1)} g per ${unit}`, tone: 'good' })
  }

  const additives = formatAdditives(product?.additives_tags)
  const hasIngredients = typeof product?.ingredients_text === 'string' && product.ingredients_text.trim().length > 0
  if (additives.length > 0) {
    flags.push({
      id: 'additives-listed',
      label: additives.length === 1 ? '1 additive listed' : `${additives.length} additives listed`,
      detail: additives.slice(0, 4).join(', ') + (additives.length > 4 ? ` +${additives.length - 4}` : ''),
      tone: 'neutral',
    })
  } else if (hasIngredients) {
    flags.push({
      id: 'no-additives-listed',
      label: 'No additives listed',
      detail: 'From submitted ingredients',
      tone: 'good',
    })
  }

  return flags
}

const ALLOWED_IMAGE_HOSTS = new Set([
  'images.openfoodfacts.org',
  'images.openfoodfacts.net',
  'static.openfoodfacts.org',
])

/** Allow only HTTPS Open Food Facts product image URLs (matches CSP & cache constraints). */
export function sanitizeImageUrl(value) {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > 500) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:') return null
    if (parsed.username || parsed.password || parsed.port) return null
    if (!ALLOWED_IMAGE_HOSTS.has(parsed.hostname.toLowerCase())) return null
    return parsed.toString()
  } catch {
    return null
  }
}

/** Bundle a complete, safe one-glance product label summary. */
export function buildProductSummary(product) {
  const safe = product && typeof product === 'object' ? product : {}
  const drink = isDrinkProduct(safe)
  const displayName = resolveProductName(safe) || String(safe.product_name ?? 'Unnamed product').trim()
  const nutriscore = normalizeNutriscore(safe.nutriscore_grade)
  const nova = normalizeNova(safe.nova_group)
  const nutrients = getNutrientRows(safe)
  const flags = getFactualFlags(safe)
  const allergens = formatAllergens(safe.allergens_tags)
  const additives = formatAdditives(safe.additives_tags)
  const ingredientsText = typeof safe.ingredients_text === 'string' && safe.ingredients_text.trim()
    ? safe.ingredients_text.trim()
    : null
  const imageUrl = sanitizeImageUrl(safe.image_front_small_url)

  return {
    code: String(safe.code ?? '').trim(),
    displayName,
    brand: typeof safe.brands === 'string' ? safe.brands.trim() : '',
    quantity: typeof safe.quantity === 'string' ? safe.quantity.trim() : '',
    imageUrl,
    basisLabel: drink ? 'Per 100 ml' : 'Per 100 g',
    nutriscore,
    nova,
    nutrients,
    flags,
    allergens,
    additives,
    ingredientsText,
  }
}
