import { createClient } from '@supabase/supabase-js'

export const FOUND_TTL_MS = 30 * 24 * 60 * 60 * 1_000     // 30 days
export const NOT_FOUND_TTL_MS = 7 * 24 * 60 * 60 * 1_000  // 7 days

const MAX_CATEGORIES = 25
const MAX_ALLERGENS = 40
const MAX_ADDITIVES = 60
const MAX_RAW_TAGS = 200
const MAX_NUTRIMENTS_BYTES = 4_096
const PRUNE_MAX_ROWS = 50_000
const PRUNE_SAMPLE_RATE = 0.01 // ~1% of writes opportunistically prune

const ALLOWED_GRADES = new Set(['a', 'b', 'c', 'd', 'e'])
const ALLOWED_IMAGE_HOSTS = new Set([
  'images.openfoodfacts.org',
  'images.openfoodfacts.net',
  'static.openfoodfacts.org',
])

const NUTRIMENT_MAX = {
  'energy-kcal_100g': 1_000,
  'energy-kj_100g': 4_200,
  energy_100g: 4_200,
  sugars_100g: 100,
  'saturated-fat_100g': 100,
  fat_100g: 100,
  salt_100g: 100,
  sodium_100g: 100,
  proteins_100g: 100,
  fiber_100g: 100,
  carbohydrates_100g: 100,
}
const NUTRIMENT_KEYS = Object.keys(NUTRIMENT_MAX)

const SELECT_COLS = [
  'code',
  'status',
  'product_name',
  'product_name_en',
  'generic_name',
  'brands',
  'quantity',
  'image_front_small_url',
  'categories_tags',
  'allergens_tags',
  'additives_tags',
  'nutriscore_grade',
  'nova_group',
  'nutriments',
  'ingredients_text',
  'fetched_at',
  'expires_at',
].join(', ')

function logDbError(action, error) {
  const detail = error?.code || error?.message || 'unknown error'
  console.error(`[nutritionCache] ${action} failed:`, String(detail).slice(0, 160))
}

function clampText(value, maxLen) {
  if (typeof value !== 'string') return ''
  return value.trim().slice(0, maxLen)
}

/** Prefer `en:*` tags first so localized duplicates never evict English tags. */
export function compactTags(tags, limit = MAX_CATEGORIES) {
  if (!Array.isArray(tags)) return []
  const cleaned = []
  const seen = new Set()
  // Cap raw array length before copying/sorting to bound CPU and memory.
  const capped = tags.slice(0, Math.max(limit * 4, MAX_RAW_TAGS))
  const sorted = capped
    .filter((t) => typeof t === 'string')
    .map((t) => t.trim().toLowerCase().slice(0, 120))
    .filter((t) => t.length > 0)
    .sort((a, b) => {
      const aEn = a.startsWith('en:') ? 0 : 1
      const bEn = b.startsWith('en:') ? 0 : 1
      return aEn - bEn
    })
  for (const tag of sorted) {
    if (seen.has(tag)) continue
    seen.add(tag)
    cleaned.push(tag)
    if (cleaned.length >= limit) break
  }
  return cleaned
}

export function sanitizeNutriscore(value) {
  if (typeof value !== 'string') return null
  const grade = value.trim().toLowerCase()
  return ALLOWED_GRADES.has(grade) ? grade : null
}

export function sanitizeNovaGroup(value) {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  if (!Number.isInteger(num) || num < 1 || num > 4) return null
  return num
}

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

export function sanitizeNutriments(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const result = {}
  for (const key of NUTRIMENT_KEYS) {
    const val = raw[key]
    if (val === null || val === undefined || val === '') continue
    const num = Number(val)
    const max = NUTRIMENT_MAX[key]
    if (!Number.isFinite(num) || num < 0 || num > max) continue
    result[key] = Math.round(num * 1000) / 1000
  }
  const rawUnit = typeof raw.energy_unit === 'string' ? raw.energy_unit.trim().toLowerCase() : ''
  if (rawUnit === 'kcal' || rawUnit === 'kj') {
    result.energy_unit = rawUnit
  }
  const serialized = JSON.stringify(result)
  if (Buffer.byteLength(serialized, 'utf8') > MAX_NUTRIMENTS_BYTES) {
    return {}
  }
  return result
}

export function sanitizeProductPayload(product, fallbackCode) {
  const productName = clampText(product?.product_name, 300)
  const productNameEn = clampText(product?.product_name_en, 300)
  const genericName = clampText(product?.generic_name, 300)
  const effectiveName = productName || productNameEn || genericName
  if (!effectiveName) return null

  const ingredientsText = clampText(product?.ingredients_text, 4_000)
  const imageUrl = sanitizeImageUrl(product?.image_front_small_url)
  const nutriscoreGrade = sanitizeNutriscore(product?.nutriscore_grade)
  const novaGroup = sanitizeNovaGroup(product?.nova_group)
  // Always key normalized payload to the validated lookup barcode so cache hits and misses agree.
  const code = String(fallbackCode || product?.code || '').trim()

  return {
    code,
    product_name: effectiveName,
    ...(productNameEn ? { product_name_en: productNameEn } : {}),
    ...(genericName ? { generic_name: genericName } : {}),
    brands: clampText(product?.brands, 200),
    quantity: clampText(product?.quantity, 100),
    image_front_small_url: imageUrl,
    categories_tags: compactTags(product?.categories_tags, MAX_CATEGORIES),
    allergens_tags: compactTags(product?.allergens_tags, MAX_ALLERGENS),
    additives_tags: compactTags(product?.additives_tags, MAX_ADDITIVES),
    nutriscore_grade: nutriscoreGrade,
    nova_group: novaGroup,
    nutriments: sanitizeNutriments(product?.nutriments),
    ingredients_text: ingredientsText || null,
  }
}

export function getServiceRoleConfig() {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '')
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  return { url, serviceKey, configured: Boolean(url && serviceKey) }
}

/**
 * Server-only Supabase client backed by SUPABASE_SERVICE_ROLE_KEY for reading
 * and writing `public.product_nutrition_cache`. Returns null when unset so
 * local dev and previews fall back cleanly to live Open Food Facts lookups.
 */
export function createNutritionCacheClient({
  createClientImpl = createClient,
  config,
  now = () => Date.now(),
  random = Math.random,
} = {}) {
  const { url, serviceKey, configured } = config ?? getServiceRoleConfig()
  if (!configured) return null

  const supabase = createClientImpl(url, serviceKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  })

  async function maybePrune() {
    if (random() >= PRUNE_SAMPLE_RATE) return
    try {
      const { error } = await supabase.rpc('prune_product_nutrition_cache', { p_max_rows: PRUNE_MAX_ROWS })
      if (error) logDbError('prune', error)
    } catch (err) {
      logDbError('prune', err)
    }
  }

  return {
    async read(code) {
      try {
        const { data, error } = await supabase
          .from('product_nutrition_cache')
          .select(SELECT_COLS)
          .eq('code', code)
          .maybeSingle()
        if (error) {
          logDbError('read', error)
          return null
        }
        return data || null
      } catch (err) {
        logDbError('read', err)
        return null
      }
    },

    async writeFound(code, product, ttlMs = FOUND_TTL_MS) {
      const ts = now()
      const row = {
        code,
        status: 'found',
        product_name: clampText(product?.product_name, 300) || null,
        product_name_en: clampText(product?.product_name_en, 300) || null,
        generic_name: clampText(product?.generic_name, 300) || null,
        brands: clampText(product?.brands, 200),
        quantity: clampText(product?.quantity, 100),
        image_front_small_url: sanitizeImageUrl(product?.image_front_small_url),
        categories_tags: compactTags(product?.categories_tags, MAX_CATEGORIES),
        allergens_tags: compactTags(product?.allergens_tags, MAX_ALLERGENS),
        additives_tags: compactTags(product?.additives_tags, MAX_ADDITIVES),
        nutriscore_grade: sanitizeNutriscore(product?.nutriscore_grade),
        nova_group: sanitizeNovaGroup(product?.nova_group),
        nutriments: sanitizeNutriments(product?.nutriments),
        ingredients_text: clampText(product?.ingredients_text, 4_000) || null,
        source: 'open_food_facts',
        fetched_at: new Date(ts).toISOString(),
        expires_at: new Date(ts + ttlMs).toISOString(),
        last_hit_at: new Date(ts).toISOString(),
      }
      try {
        const { error } = await supabase.from('product_nutrition_cache').upsert(row, { onConflict: 'code' })
        if (error) logDbError('writeFound', error)
        await maybePrune()
      } catch (err) {
        logDbError('writeFound', err)
      }
    },

    async writeNotFound(code, ttlMs = NOT_FOUND_TTL_MS) {
      const ts = now()
      const row = {
        code,
        status: 'not_found',
        product_name: null,
        product_name_en: null,
        generic_name: null,
        brands: '',
        quantity: '',
        image_front_small_url: null,
        categories_tags: [],
        allergens_tags: [],
        additives_tags: [],
        nutriscore_grade: null,
        nova_group: null,
        nutriments: {},
        ingredients_text: null,
        source: 'open_food_facts',
        fetched_at: new Date(ts).toISOString(),
        expires_at: new Date(ts + ttlMs).toISOString(),
        last_hit_at: new Date(ts).toISOString(),
      }
      try {
        const { error } = await supabase.from('product_nutrition_cache').upsert(row, { onConflict: 'code' })
        if (error) logDbError('writeNotFound', error)
        await maybePrune()
      } catch (err) {
        logDbError('writeNotFound', err)
      }
    },

    async touchHit(code) {
      try {
        const { error } = await supabase.rpc('record_product_nutrition_cache_hit', { p_code: code })
        if (error) logDbError('touchHit', error)
      } catch (err) {
        logDbError('touchHit', err)
      }
    },
  }
}

export function rowToProduct(row) {
  if (!row || !row.product_name) return null
  return {
    code: String(row.code || '').trim(),
    product_name: String(row.product_name).trim(),
    ...(row.product_name_en ? { product_name_en: String(row.product_name_en).trim() } : {}),
    ...(row.generic_name ? { generic_name: String(row.generic_name).trim() } : {}),
    brands: typeof row.brands === 'string' ? row.brands.trim() : '',
    quantity: typeof row.quantity === 'string' ? row.quantity.trim() : '',
    image_front_small_url: sanitizeImageUrl(row.image_front_small_url),
    categories_tags: Array.isArray(row.categories_tags) ? row.categories_tags : [],
    allergens_tags: Array.isArray(row.allergens_tags) ? row.allergens_tags : [],
    additives_tags: Array.isArray(row.additives_tags) ? row.additives_tags : [],
    nutriscore_grade: sanitizeNutriscore(row.nutriscore_grade),
    nova_group: sanitizeNovaGroup(row.nova_group),
    nutriments: sanitizeNutriments(row.nutriments),
    ingredients_text: typeof row.ingredients_text === 'string' && row.ingredients_text.trim()
      ? row.ingredients_text.trim()
      : null,
  }
}
