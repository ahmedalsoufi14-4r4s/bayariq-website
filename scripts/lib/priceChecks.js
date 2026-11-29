// Price checks on the products of the branch files. They find prices that are probably wrong,
// so the build can hide those products until the family has checked them, and list them in
// price-check.md. Pure functions: scripts/lib/priceChecks.test.js tests them.
// A product here is { id, name, category, prices: { 'kilo-14': 16.5, ... } }.
import { nameKey } from './branchItems.js'

// Two products with the same name in one branch whose prices are this far apart (the dearer one
// costs half as much again or more) are probably one product entered twice.
const SAME_NAME_RATIO = 1.5
// One product whose price in one branch is three times its price in another.
const BRANCH_GAP_RATIO = 3
// A price at least this many times the usual price of similar products, and at least this much.
const VERY_HIGH_RATIO = 10
const VERY_HIGH_MIN = 100
// Fewer similar products than this say too little about the usual price.
const MIN_SIMILAR = 5

function ratio(prices) {
  return Math.max(...prices) / Math.min(...prices)
}

function median(numbers) {
  const sorted = [...numbers].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

// The ids of products that share their name (without the carton count) with another product of
// the same branch at a clearly different price. All products of such a group are listed: only
// the family knows which price is right.
export function findSameNameDifferentPrices(products) {
  const flagged = new Set()
  const branches = new Set(products.flatMap((p) => Object.keys(p.prices)))
  for (const branch of branches) {
    const groups = new Map()
    for (const product of products) {
      const price = product.prices[branch]
      if (price === undefined) continue
      const key = nameKey(product.name)
      if (!groups.has(key)) groups.set(key, [])
      groups.get(key).push({ id: product.id, price })
    }
    for (const group of groups.values()) {
      if (group.length < 2) continue
      if (ratio(group.map((entry) => entry.price)) >= SAME_NAME_RATIO) {
        for (const entry of group) flagged.add(entry.id)
      }
    }
  }
  return [...flagged]
}

// The ids of products whose price in one branch is three times or more its price in another.
export function findBranchPriceGaps(products) {
  return products
    .filter((product) => {
      const prices = Object.values(product.prices)
      return prices.length > 1 && ratio(prices) >= BRANCH_GAP_RATIO
    })
    .map((product) => product.id)
}

// The ids of products far dearer than similar ones: the same first word in the same category.
export function findVeryHighPrices(products) {
  const groups = new Map()
  const keyOf = (product) => `${product.category} ${product.name.split(' ')[0]}`
  for (const product of products) {
    const key = keyOf(product)
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(Math.min(...Object.values(product.prices)))
  }
  return products
    .filter((product) => {
      const similar = groups.get(keyOf(product))
      if (similar.length < MIN_SIMILAR) return false
      const highest = Math.max(...Object.values(product.prices))
      return (
        highest >= VERY_HIGH_MIN && highest >= median(similar) * VERY_HIGH_RATIO
      )
    })
    .map((product) => product.id)
}

// ---------------------------------------------------------------------------------------------
// Pack counts: names like "رز 4 * 10 كجم" (4 bags of 10 kg) whose price looks like the price of
// one piece. Nothing is hidden for this: the list is for the family to check.
//
// It works out the price per kilo, liter or piece twice, once as if the price were for one piece
// (10 kg) and once as if it were for the whole pack (40 kg), and compares both with the usual
// price of similar products. A price far too low for the whole pack, but normal for one piece,
// goes on the list.

// A whole-pack price counts as far too low below one third of the usual price.
const TOO_LOW = 1 / 3

// The units in product names, each with what it measures and how many kg, liters or pieces it is.
const NAME_UNITS = [
  { pattern: /^(كجم|كيلو|كغ|كغم|ك)(?![ء-ي])/, kind: 'kg', size: 1 },
  { pattern: /^(جم|جرام|غم|غرام|غ|ج)(?![ء-ي])/, kind: 'kg', size: 0.001 },
  { pattern: /^(لتر)(?![ء-ي])/, kind: 'liter', size: 1 },
  { pattern: /^(مل|ملي)(?![ء-ي])/, kind: 'liter', size: 0.001 },
  {
    pattern:
      /^(خيط|كيس|اكياس|ظرف|منديل|مناديل|حبة|حبات|حبه|قطعة|قطع|رول|فوطة|فوط|ورقة|علبة|كبسولة|كبسولات|باكت|حفاضة|حفاظة|حفاض)/,
    kind: 'piece',
    size: 1,
  },
]

// "6 * 6 * 70", with or without spaces around the stars.
const PACK_COUNT = /\d+(?:\.\d+)?(?:\s*[*×]\s*\d+(?:\.\d+)?)+/
// Offers and free extras have their own arithmetic, so they are left out.
const OFFER = /\+|مجان|عرض/

function findUnit(text) {
  return NAME_UNITS.find((unit) => unit.pattern.test(text.trim()))
}

// "رز 4 * 10 كجم" -> { count: 4, size: 10, kind: 'kg' }, or null without a pack count.
// A name that ends in plain numbers, like tissues "6 * 6 * 70", counts pieces.
export function readPack(name) {
  const match = name.match(PACK_COUNT)
  if (!match || OFFER.test(name)) return null
  const numbers = match[0].split(/[*×]/).map(Number)
  const rest = name.slice(match.index + match[0].length)
  const endsInNumbers = numbers.length > 2 && rest.trim() === ''
  const unit =
    findUnit(rest) ?? (endsInNumbers ? { kind: 'piece', size: 1 } : null)
  if (!unit) return null
  const last = numbers.pop()
  const count = numbers.reduce((product, number) => product * number, 1)
  return count > 1 ? { count, size: last * unit.size, kind: unit.kind } : null
}

// The size of a product without a pack count: "سكر 5 كجم" -> { size: 5, kind: 'kg' }, or null.
export function readSize(name) {
  if (/[*×]/.test(name)) return null
  const matches = [...name.matchAll(/(\d+(?:\.\d+)?)\s*([ء-ي]+)/g)]
  for (const match of matches.reverse()) {
    const unit = findUnit(match[2])
    if (unit) return { size: Number(match[1]) * unit.size, kind: unit.kind }
  }
  return null
}

// How far apart two prices are: 2 and 4 are as far apart as 10 and 20.
function distance(a, b) {
  return Math.abs(Math.log(a / b))
}

// The products with a pack count in their name and a price that looks like one piece, each as
// { product, price, pack, usual, forAll }. price is the lowest of its branch prices.
export function findPackPrices(products) {
  // The keys that group similar products: the same first word in the same category, then the
  // whole category.
  const similarKeys = (product, kind) => [
    `${product.category} ${kind} ${product.name.split(' ')[0]}`,
    `${product.category} ${kind}`,
  ]
  const lowest = (product) => Math.min(...Object.values(product.prices))

  // The usual prices: key -> the prices per kg, liter or piece of the products without a pack.
  const pricesByKey = new Map()
  for (const product of products) {
    const size = readSize(product.name)
    if (!size?.size) continue
    for (const key of similarKeys(product, size.kind)) {
      if (!pricesByKey.has(key)) pricesByKey.set(key, [])
      pricesByKey.get(key).push(lowest(product) / size.size)
    }
  }

  return products.flatMap((product) => {
    const pack = readPack(product.name)
    if (!pack) return []
    const key = similarKeys(product, pack.kind).find(
      (item) => pricesByKey.get(item)?.length >= MIN_SIMILAR,
    )
    if (!key) return []
    const usual = median(pricesByKey.get(key))
    const price = lowest(product)
    const forOne = price / pack.size
    const forAll = forOne / pack.count
    const looksLikeOne =
      forAll < usual * TOO_LOW &&
      distance(forOne, usual) < distance(forAll, usual)
    return looksLikeOne ? [{ product, price, pack, usual, forAll }] : []
  })
}
