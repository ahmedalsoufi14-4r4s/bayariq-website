// Checks the product files the site loads (public/data/, made by `npm run products`) against the
// branch files they come from (data-source/branches/).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BRANCH_FILES, isShown } from './branchItems.js'

function readJson(path) {
  return JSON.parse(
    readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'),
  )
}

const catalog = readJson('public/data/catalog.json')
const products = catalog.categories.flatMap((category) =>
  readJson(`public/data/${category.dataFile}`),
)
const byId = new Map(products.map((product) => [product.id, product]))
const branchItems = Object.entries(BRANCH_FILES).map(([file, branchId]) => ({
  branchId,
  items: readJson(`data-source/branches/${file}.json`).items,
}))

function sourceItem(branchId, posCode) {
  return branchItems
    .find((branch) => branch.branchId === branchId)
    .items.find((item) => item.posCode === posCode)
}

describe('the product files', () => {
  it('say the prices include 15% VAT', () => {
    expect(catalog.vatIncluded).toBe(true)
    expect(catalog.vatRate).toBe(0.15)
  })

  it('take the price from the branch file, with no VAT added again', () => {
    // Almarai fresh milk 2.85 L in Kilo 14: 14.35 before VAT, 16.50 with it.
    const milkSource = sourceItem('kilo-14', '1030757')
    expect(milkSource.priceExVat).toBe(14.35)
    expect(milkSource.price).toBe(16.5)
    expect(byId.get('1030757').prices['kilo-14']).toBe(16.5)
    // Nido: 69.00 in Kilo 14 and 72.00 in Al Harazat.
    expect(byId.get('1030021').prices['kilo-14']).toBe(69)
    expect(byId.get('1030021').prices['al-harazat']).toBe(72)
  })

  it('have every id only once', () => {
    expect(byId.size).toBe(products.length)
  })

  it('give each branch only the items it has in stock with a price, at its own price', () => {
    for (const { branchId, items } of branchItems) {
      for (const item of items) {
        const product = byId.get(item.id)
        if (!product) continue
        if (isShown(item)) {
          expect(product.prices[branchId], item.id).toBe(item.price)
        } else {
          expect(product.prices[branchId], item.id).toBeUndefined()
        }
      }
    }
  })

  it('leave out items no branch shows', () => {
    const shownAnywhere = new Set(
      branchItems.flatMap(({ items }) =>
        items.filter(isShown).map((item) => item.id),
      ),
    )
    for (const product of products) {
      expect(shownAnywhere.has(product.id), product.id).toBe(true)
    }
  })

  it('keep Al Harazat items', () => {
    expect(catalog.counts['al-harazat']).toBeGreaterThan(5000)
  })

  it('show the featured products only where they are sold', () => {
    for (const product of catalog.featured) {
      expect(Object.keys(product.prices).length).toBeGreaterThan(0)
    }
  })
})
