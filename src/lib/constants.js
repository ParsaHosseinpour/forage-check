/** Shared Forage vocabulary: categories (display order) and units. */
export const CATEGORIES = [
  { value: 'produce', label: 'Produce' },
  { value: 'protein', label: 'Protein' },
  { value: 'dairy', label: 'Dairy' },
  { value: 'grains', label: 'Grains' },
  { value: 'pantry', label: 'Pantry' },
  { value: 'frozen', label: 'Frozen' },
  { value: 'other', label: 'Other' },
]

export const UNITS = [
  '',
  'g',
  'kg',
  'ml',
  'L',
  'oz',
  'lb',
  'cup',
  'tbsp',
  'tsp',
  'piece',
  'bunch',
  'clove',
  'slice',
]

export const FORAGE_HOME_URL = 'https://forages.cv'
export const FORAGE_FRIDGE_URL = 'https://forages.cv/fridge'
export const FORAGE_PRIVACY_URL = 'https://forages.cv/privacy'
export const OPEN_FOOD_FACTS_URL = 'https://world.openfoodfacts.org'
export const SOURCE_CODE_URL = 'https://github.com/ParsaHosseinpour/forage-check'
export const BARCODE_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e']
export const BARCODE_PATTERN = /^\d{8,14}$/

export const SAMPLE_BARCODES = [
  { code: '3017620422003', label: 'Nutella' },
  { code: '5449000000996', label: 'Coca-Cola' },
]
