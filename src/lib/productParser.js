import { BARCODE_PATTERN, CATEGORIES, UNITS } from './constants.js'

const WEIGHT_TO_G = { g: 1, kg: 1000, oz: 28.35, lb: 453.6 }
const VOLUME_TO_ML = { ml: 1, l: 1000, 'fl oz': 29.57, cup: 240, tbsp: 15, tsp: 5 }

const UNIT_ALIASES = {
  g: 'g', gm: 'g', gms: 'g', gr: 'g', gram: 'g', grams: 'g',
  kg: 'kg', kilogram: 'kg', kilograms: 'kg',
  ml: 'ml', milliliter: 'ml', milliliters: 'ml', millilitre: 'ml', millilitres: 'ml',
  cl: 'cl',
  l: 'L', ltr: 'L', liter: 'L', liters: 'L', litre: 'L', litres: 'L',
  oz: 'oz', ounce: 'oz', ounces: 'oz',
  lb: 'lb', lbs: 'lb', pound: 'lb', pounds: 'lb',
  'fl oz': 'fl oz', 'fluid ounce': 'fl oz', 'fluid ounces': 'fl oz',
  cup: 'cup', cups: 'cup',
  tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp',
  tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp',
  piece: 'piece', pieces: 'piece', pc: 'piece', pcs: 'piece',
  bunch: 'bunch', clove: 'clove', slice: 'slice',
}

const VALID_CATEGORIES = new Set(CATEGORIES.map((c) => c.value))
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

/** Strip spaces/hyphens and validate an 8-14 digit EAN/UPC barcode. */
export function validateBarcode(raw) {
  const cleaned = String(raw ?? '').replace(/[\s-]+/g, '')
  return BARCODE_PATTERN.test(cleaned) ? cleaned : null
}

/**
 * Normalize package quantity strings like "6 x 330 ml" -> "1980 ml" and
 * "400 g (14 oz) e" -> "400 g".
 */
export function normalizeQuantityString(rawQty) {
  const q = String(rawQty ?? '').trim()
  if (!q) return ''
  const primary = q.split(/[,/(]/)[0].trim().replace(/\s+[e℮]$/i, '').trim()

  const multiMatch = primary.match(/^(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*([a-zA-Z ]+)$/i)
  if (multiMatch) {
    const count = Number(multiMatch[1].replace(',', '.'))
    const each = Number(multiMatch[2].replace(',', '.'))
    const unit = multiMatch[3].trim()
    const total = count * each
    if (Number.isFinite(total) && total > 0) {
      const rounded = Number.isInteger(total) ? total : Math.round(total * 100) / 100
      return `${rounded} ${unit}`
    }
  }
  return primary
}

/** Parse numeric amount + canonical Forage unit from a quantity string. */
export function parseQuantityAndUnit(rawQty) {
  const clean = normalizeQuantityString(rawQty)
  if (!clean) return { quantity: '', unit: '' }

  const m = clean.match(/^(\d+(?:[.,]\d+)?)\s*([a-zA-Z ]+)?$/)
  if (!m) return { quantity: '', unit: '' }

  let amount = Number(m[1].replace(',', '.'))
  if (!Number.isFinite(amount) || amount <= 0) return { quantity: '', unit: '' }

  const rawUnit = (m[2] || '').trim().toLowerCase()
  let mapped = UNIT_ALIASES[rawUnit] || ''

  // Convert centiliters cleanly to ml so Forage units stay canonical.
  if (mapped === 'cl') {
    amount = Math.round(amount * 10 * 100) / 100
    mapped = 'ml'
  }
  // Keep fl oz only as ml if not in Forage's UNITS dropdown.
  if (mapped === 'fl oz') {
    amount = Math.round(amount * 29.57)
    mapped = 'ml'
  }

  return {
    quantity: String(Number.isInteger(amount) ? amount : Math.round(amount * 100) / 100),
    unit: UNITS.includes(mapped) ? mapped : '',
  }
}

/** Convert Forage weight/volume units to base metric units (g / ml). */
export function toBaseUnit(amount, unit) {
  const num = Number(amount)
  if (!Number.isFinite(num) || num <= 0) return { amount: null, unit: unit || null }
  const u = String(unit ?? '').trim().toLowerCase()
  if (WEIGHT_TO_G[u]) {
    const converted = Math.round(num * WEIGHT_TO_G[u] * 100) / 100
    return { amount: converted, unit: 'g' }
  }
  if (VOLUME_TO_ML[u]) {
    const converted = Math.round(num * VOLUME_TO_ML[u] * 100) / 100
    return { amount: converted, unit: 'ml' }
  }
  return { amount: num, unit: u || null }
}

/** Detect Forage category from ingredient/product name. */
export function detectCategory(name) {
  const n = String(name ?? '').toLowerCase().replace(/[-‐‑–—]+/g, ' ').trim()

  if (
    /\b(peanut butter|almond butter|cashew butter|coconut milk|coconut cream|almond milk|oat milk|soy milk|rice milk|chickpeas?|lentils?|split peas?|black beans?|kidney beans?|cannellini|pinto beans?|navy beans?|beans?)\b/.test(n) &&
    !/\b(green beans?|french beans?|runner beans?|string beans?)\b/.test(n)
  ) {
    return 'pantry'
  }

  if (/\b(chicken|beef|pork|lamb|turkey|salmon|tuna|shrimp|prawns?|bacon|ham|sausages?|mince|steak|fillets?|duck|veal|cod|tofu|tempeh|seitan|tilapia|trout|halibut|crab|lobster|clams?|mussels?|scallops?|chorizo|pancetta|salami|prosciutto|squid|octopus)\b/.test(n)) {
    return 'protein'
  }

  if (
    /\b(milk|cheese|butter|cream|yogurt|yoghurt|eggs?|parmesan|mozzarella|feta|cheddar|ricotta|paneer|halloumi|ghee|kefir|buttermilk|mascarpone|brie|gruyere|gouda|monterey jack)\b/.test(n) &&
    !/\b(ice cream|butterhead)\b/.test(n)
  ) {
    return 'dairy'
  }

  if (/\b(pasta|spaghetti|linguine|fettuccine|penne|rigatoni|macaroni|lasagna|lasagne|orzo|gnocchi|tagliatelle|fusilli|farfalle|ramen|udon|soba|vermicelli|rice|bread|baguette|sourdough|ciabatta|pita|naan|bagel|brioche|roti|chapati|flour|oats?|noodles?|quinoa|couscous|tortillas?|crackers?|cereal|barley|bulgur|rye|farro|polenta|semolina|cornmeal|breadcrumbs?|panko)\b/.test(n)) {
    return 'grains'
  }

  if (
    /\b(bell peppers?|red peppers?|green peppers?|yellow peppers?|orange peppers?|sweet peppers?|jalapenos?|serrano|poblano|green beans?|french beans?|runner beans?)\b/.test(n) &&
    !/\b(flakes?|powder|paste|sauce)\b/.test(n)
  ) {
    return 'produce'
  }

  if (/\b(salt|black pepper|white pepper|ground pepper|peppercorns?|cayenne|paprika|cumin|turmeric|cinnamon|oregano|thyme|rosemary|curry|coriander|cardamom|saffron|sumac|nutmeg|allspice|star anise|fennel seeds?|sesame seeds?|oil|vinegar|soy|tamari|worcestershire|sauce|spices?|sugar|honey|syrup|stock|broth|extract|baking|yeast|cornstarch|cornflour|cocoa|chocolate|mustard|ketchup|mayo|mayonnaise|paste|powder|seasoning|olives?|capers?|tahini|miso|canned|tinned|lard|bay lea(?:f|ves)|pepper flakes?|jam|spread)\b/.test(n)) {
    return 'pantry'
  }

  if (/\bpepper\b/.test(n)) return 'pantry'

  if (/\b(frozen|ice cream|gelato|sorbet|popsicles?|peas|garden peas|green peas|petit pois)\b/.test(n)) {
    return 'frozen'
  }

  return 'produce'
}

/**
 * Refine category using Open Food Facts `categories_tags` when the product name
 * alone falls back to `produce` (common for packaged drinks, spreads, or snacks).
 */
export function mapCategoryFromTags(categoriesTags, name) {
  const detected = detectCategory(name)
  if (detected !== 'produce') return detected

  const tags = Array.isArray(categoriesTags)
    ? categoriesTags.map((t) => String(t || '').toLowerCase())
    : []
  if (tags.length === 0) return detected

  const has = (re) => tags.some((t) => re.test(t))

  if (has(/^en:(?:frozen|ice-creams|sorbets|gelatos)/)) return 'frozen'
  if (has(/^en:(?:.*-(?:milks|cheeses|yogurts|yoghurts|butters)|dairies|dairy|milks|cheeses|yogurts|yoghurts|eggs|butters|creams|fermented-milk-products)$/)) return 'dairy'
  if (has(/^en:(?:.*-(?:meats|sausages|fishes|seafood)|meats|poultry|seafood|fishes|fish|tofu|egg-substitutes|meat-alternatives|cured-meats|sausages|charcuteries)$/)) return 'protein'
  if (has(/^en:(?:.*-(?:breads|pastas|cereals|flours|noodles|rices)|pastas|breads|cereals|rices|noodles|flours|oats|breakfast-cereals|crackers|biscuits-and-cakes|baked-goods)$/)) return 'grains'
  if (has(/^en:(?:condiments|sauces|.*-sauces|spices|oils|.*-oils|vinegars|legumes|canned-foods|spreads|.*-spreads|sweet-spreads|sugars|honeys|baking-aids|nut-butters|jams|stocks|broths|cocoa-and-its-products)$/)) return 'pantry'
  if (has(/^en:(?:.*-(?:juices|nectars|drinks|sodas|waters|beverages|coffees|teas)|beverages|waters|juices|nectars|sodas|soft-drinks|coffees|teas|plant-based-beverages|snacks|chips|chocolates|confectioneries)$/)) return 'other'
  if (has(/^en:(?:fruits|vegetables|fresh-fruits|fresh-vegetables|produce|herbs|salads)$/)) return 'produce'

  return detected
}

/**
 * Pick the clearest grocery name when Open Food Facts stores a terse flavor
 * word in `product_name` (e.g. "Orange" for orange juice).
 */
export function resolveProductName(product) {
  const primary = String(product?.product_name ?? '').trim()
  const english = String(product?.product_name_en ?? '').trim()
  const generic = String(product?.generic_name ?? '').trim()
  const tags = Array.isArray(product?.categories_tags)
    ? product.categories_tags.map((t) => String(t || '').toLowerCase())
    : []

  let candidate = primary || english || generic
  if (!candidate) return ''

  const wordCount = candidate.split(/\s+/).filter(Boolean).length
  if (wordCount === 1) {
    const lc = candidate.toLowerCase()
    const richer = [english, generic].find((alt) => {
      if (!alt) return false
      const altWords = alt.split(/\s+/).filter(Boolean).length
      return altWords > 1 && altWords <= 6 && alt.toLowerCase().includes(lc)
    })
    if (richer) {
      candidate = richer
    } else if (tags.some((t) => /^en:(?:.*-juices|juices|fruit-juices)$/.test(t)) && !/\bjuice\b/i.test(candidate)) {
      candidate = `${candidate} juice`
    } else if (tags.some((t) => /^en:(?:.*-nectars|nectars)$/.test(t)) && !/\bnectar\b/i.test(candidate)) {
      candidate = `${candidate} nectar`
    } else if (tags.some((t) => /^en:(?:.*-yogurts|.*-yoghurts|yogurts|yoghurts)$/.test(t)) && !/\byogh?urt\b/i.test(candidate)) {
      candidate = `${candidate} yogurt`
    } else if (tags.some((t) => /^en:(?:.*-milks|milks|plant-based-beverages)$/.test(t)) && !/\bmilk\b/i.test(candidate)) {
      candidate = `${candidate} milk`
    } else if (tags.some((t) => /^en:(?:.*-sauces|sauces)$/.test(t)) && !/\bsauce\b/i.test(candidate)) {
      candidate = `${candidate} sauce`
    } else if (tags.some((t) => /^en:(?:.*-soups|soups)$/.test(t)) && !/\bsoup\b/i.test(candidate)) {
      candidate = `${candidate} soup`
    } else if (tags.some((t) => /^en:(?:.*-jams|jams)$/.test(t)) && !/\bjam\b/i.test(candidate)) {
      candidate = `${candidate} jam`
    }
  }

  return candidate.replace(/\s+/g, ' ').trim()
}

/** Build an editable "Add to Forage" draft from a normalized OFF product. */
export function toFridgeDraft(product) {
  const cleanedName = resolveProductName(product)
    .replace(/^(fresh|dried|frozen|organic)\s+/i, '')
    .trim()
  const displayName = cleanedName
    ? cleanedName.charAt(0).toUpperCase() + cleanedName.slice(1)
    : ''
  const { quantity, unit } = parseQuantityAndUnit(product?.quantity)
  const category = mapCategoryFromTags(product?.categories_tags, displayName || cleanedName)

  return {
    name: displayName,
    quantity,
    unit,
    category,
    expires_on: '',
  }
}

const VALID_UNITS = new Set(UNITS.filter(Boolean))
const MAX_NAME_LEN = 200
const MAX_QUANTITY = 100_000

function isValidCalendarDate(isoDate) {
  if (!ISO_DATE_RE.test(isoDate)) return false
  const [y, m, d] = isoDate.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1, d))
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  )
}

/**
 * Build the exact Supabase `public.fridge_items` insert row matching Forage's
 * live schema:
 *   user_id (uuid), name (text), quantity (numeric|null), unit (text|null),
 *   category (text), expires_on (date, optional)
 */
export function buildFridgeInsertPayload(draft, userId) {
  const cleanName = String(draft?.name ?? '').trim()
  if (!cleanName) throw new Error('Enter a product name.')
  if (cleanName.length > MAX_NAME_LEN) {
    throw new Error(`Product name must be ${MAX_NAME_LEN} characters or fewer.`)
  }
  if (!userId) throw new Error('Please sign in to save items to Forage.')

  const rawQty = draft?.quantity === '' || draft?.quantity == null ? null : Number(draft.quantity)
  if (rawQty !== null && (!Number.isFinite(rawQty) || rawQty < 0)) {
    throw new Error('Quantity must be a valid positive number.')
  }
  if (rawQty !== null && rawQty > MAX_QUANTITY) {
    throw new Error(`Quantity must be ${MAX_QUANTITY.toLocaleString()} or less.`)
  }

  const rawUnit = String(draft?.unit ?? '').trim()
  if (rawUnit && !VALID_UNITS.has(rawUnit)) {
    throw new Error('Choose a valid unit.')
  }

  let quantity = null
  let unit = null
  if (rawQty !== null && rawQty > 0) {
    if (rawUnit) {
      const base = toBaseUnit(rawQty, rawUnit)
      quantity = base.amount
      unit = base.unit
    } else {
      quantity = rawQty
    }
  }

  const category = VALID_CATEGORIES.has(draft?.category) ? draft.category : 'other'
  const rawExpiry = String(draft?.expires_on ?? '').trim()
  if (rawExpiry && !isValidCalendarDate(rawExpiry)) {
    throw new Error('Use-by date must be a valid calendar date (YYYY-MM-DD).')
  }

  return {
    user_id: userId,
    name: cleanName,
    quantity,
    unit,
    category,
    ...(rawExpiry ? { expires_on: rawExpiry } : {}),
  }
}
