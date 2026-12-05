// Price checks on the products of the branch files. They find prices that are probably wrong,
// so the build can hide those products until the family has checked them, and list them in
// price-check.md. Pure functions: scripts/sources/stock-report/priceChecks.test.js tests them. (The carton counts
// in names are handled by cartonCounts.js.)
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
