// with { type: 'json' } lets Node.js import it too: the Playwright tests use this file.
import skipWords from '../data/brandSkipWords.json' with { type: 'json' }
import { normalizeText } from './productSearch.js'

// The filters, the sorting and the details that the category pages and the product page work out
// from the product names: the POS export has no brand or size field, so they come from the names.

// Everything that is not a letter: digits, dots, stars, brackets.
const NOT_LETTERS = /[^\p{L}]/gu

// brandSkipWords.json: words that say what a product is (حليب, جبنة, عصير) or what it is like
// (طازج, كبير), not who makes it. They are compared after normalizeText.
const SKIP = new Set(skipWords.map((word) => normalizeText(word)))

// "المراعي" and "مراعي" are the same brand. The article only goes when two letters stay.
function withoutArticle(key) {
  return key.length >= 4 && key.startsWith('ال') ? key.slice(2) : key
}

// The words of a name, each as written (label) and normalized without signs (key).
function nameWords(name) {
  return name
    .split(/\s+/)
    .map((word) => ({
      label: word.replace(NOT_LETTERS, ''),
      key: normalizeText(word).replace(NOT_LETTERS, ''),
    }))
    .filter((word) => word.key.length >= 2)
}

// The brand of a product, from the start of its name: the first of its first three words that is
// not a generic word. "حليب المراعي طازج" gives المراعي, "نادك لبن" gives نادك. "ابو" and "ام" start
// two-word brands, like "ابو كاس". Gives { key, label }, or null when no word qualifies.
export function getBrand(name) {
  const words = nameWords(name)
  for (const [index, word] of words.slice(0, 3).entries()) {
    if (SKIP.has(word.key) || SKIP.has(withoutArticle(word.key))) continue
    const next = words[index + 1]
    if ((word.key === 'ابو' || word.key === 'ام') && next) {
      return {
        key: `${word.key} ${withoutArticle(next.key)}`,
        label: `${word.label} ${next.label}`,
      }
    }
    return { key: withoutArticle(word.key), label: word.label }
  }
  return null
}

// The brands of a list of products with at least `minCount` products each, the biggest first:
// [{ key, label, count }]. A brand written in two ways ("المراعي", "مراعي") shows the more
// common one.
export function listBrands(products, minCount = 3) {
  const brands = new Map()
  for (const product of products) {
    const brand = getBrand(product.name)
    if (!brand) continue
    const entry = brands.get(brand.key) ?? {
      key: brand.key,
      count: 0,
      labels: new Map(),
    }
    entry.count += 1
    entry.labels.set(brand.label, (entry.labels.get(brand.label) ?? 0) + 1)
    brands.set(brand.key, entry)
  }
  return [...brands.values()]
    .filter((entry) => entry.count >= minCount)
    .map(({ key, count, labels }) => ({
      key,
      count,
      label: [...labels].sort((a, b) => b[1] - a[1])[0][0],
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ar'))
}

// The units a size can be written in. Longer ones first, so "كجم" is not read as "جم".
const SIZE_UNITS = [
  'كيلوجرام',
  'كيلو',
  'كجم',
  'كغم',
  'كغ',
  'جرام',
  'غرام',
  'جم',
  'غم',
  'لتر',
  'ليتر',
  'ملل',
  'مل',
  'اونز',
  'خيط',
  'ظرف',
  'حبة',
  'حبه',
  'قطعة',
  'قطعه',
]
// A number (2.85), maybe times other numbers (6 * 200), then a unit that ends there: the
// lookahead stops "جم" from matching the start of "جمبري".
const SIZE = new RegExp(
  `(\\d+(?:[.,]\\d+)?(?:\\s*[*×xX]\\s*\\d+(?:[.,]\\d+)?)*)\\s*(${SIZE_UNITS.join('|')})(?=$|[\\s)\\]،,+-])`,
  'g',
)

// The size printed in a name, like "2.85 لتر" or "6 × 200 جم", or null. When a name has more
// than one, the last one is the pack's own size.
export function getSize(name) {
  const matches = [...name.matchAll(SIZE)]
  if (matches.length === 0) return null
  const [, amount, unit] = matches.at(-1)
  return `${amount.replace(/\s*[*×xX]\s*/g, ' × ')} ${unit}`
}

// The ways a list can be sorted, the first one being the default.
export const SORTS = ['featured', 'price-low', 'price-high', 'name']

// Featured products first, then the ones with a photo, then the rest.
function rank(product) {
  if (product.featured) return 0
  return product.image ? 1 : 2
}

// Products without a price go last, whichever way prices are sorted.
function byPrice(direction) {
  return (a, b) => {
    if (a.price === null) return b.price === null ? 0 : 1
    if (b.price === null) return -1
    return (a.price - b.price) * direction
  }
}

// A sorted copy of the list. "featured" keeps the order of the product file inside each group
// (sort() keeps equal items in their order).
export function sortProducts(products, sort) {
  const list = [...products]
  if (sort === 'price-low') return list.sort(byPrice(1))
  if (sort === 'price-high') return list.sort(byPrice(-1))
  if (sort === 'name') {
    return list.sort((a, b) => a.name.localeCompare(b.name, 'ar'))
  }
  return list.sort((a, b) => rank(a) - rank(b))
}

// The products of one row of the home page: featured ones and ones with a photo first, without
// the products another row already shows (shownIds, a Set), so no product is on the page twice.
// A featured milk, for example, shows in the featured row and not again in the dairy row.
export function rowProducts(products, shownIds, size) {
  return sortProducts(products, 'featured')
    .filter((product) => !shownIds.has(product.id))
    .slice(0, size)
}

// The price ranges of the price filter, in SAR: from (included) and up to (not included).
export const PRICE_RANGES = [
  { id: '0-10', from: 0, to: 10 },
  { id: '10-25', from: 10, to: 25 },
  { id: '25-50', from: 25, to: 50 },
  { id: '50-100', from: 50, to: 100 },
  { id: '100-', from: 100, to: Infinity },
]

function isInRange(product, range) {
  return (
    product.price !== null &&
    product.price >= range.from &&
    product.price < range.to
  )
}

// The price ranges that have products, each with how many.
export function countPriceRanges(products) {
  return PRICE_RANGES.map((range) => ({
    ...range,
    count: products.filter((product) => isInRange(product, range)).length,
  })).filter((range) => range.count > 0)
}

// Keeps the products of the chosen brands (all brands when none is chosen) and of the chosen
// price range (all prices when there is none). brandKeys are keys from listBrands.
export function filterCatalog(products, { brandKeys = [], priceRange = '' }) {
  const brands = new Set(brandKeys)
  const range = PRICE_RANGES.find((item) => item.id === priceRange)
  return products.filter(
    (product) =>
      (brands.size === 0 || brands.has(getBrand(product.name)?.key)) &&
      (!range || isInRange(product, range)),
  )
}

// Products like this one, for its page: the same brand first, then the rest of its category,
// without the product itself. products is the product's category.
export function findSimilar(product, products, count) {
  const brand = getBrand(product.name)?.key
  const others = sortProducts(
    products.filter((item) => item.id !== product.id),
    'featured',
  )
  const sameBrand = others.filter(
    (item) => brand && getBrand(item.name)?.key === brand,
  )
  const rest = others.filter((item) => !sameBrand.includes(item))
  return [...sameBrand, ...rest].slice(0, count)
}
