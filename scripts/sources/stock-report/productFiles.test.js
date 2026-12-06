// Checks the product files the site loads (public/data/, made by `npm run products`) against the
// branch files they come from (data-source/branches/).
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BRANCH_FILES, cleanName, displayName, isShown } from './branchItems.js'
import { readCount, stripCount } from './cartonCounts.js'
import { hasCartonWord, isPickupOnly } from './pickupOnly.js'

function readJson(path) {
  return JSON.parse(
    readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8'),
  )
}

const catalog = readJson('public/data/catalog.json')
const products = catalog.categories.flatMap((category) =>
  readJson(`public/data/${category.dataFile}`),
)
const byId = new Map(products.map((product) => [product.id, product]))
const websiteNames = readJson('data-source/website-names-2026-11-22.json')
const featuredIds = readJson('data/featured-products.json')
const pickupOverrides = readJson('data/pickup-only.json')
const branchItems = Object.entries(BRANCH_FILES).map(([file, branchId]) => ({
  branchId,
  items: readJson(`data-source/branches/${file}.json`).items,
}))

// The POS name of each product id.
const posNames = new Map(
  branchItems.flatMap(({ items }) => items.map((item) => [item.id, item.name])),
)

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

  it('use the POS name with or without its carton count (with the 22 Nov spacing when it is the same name)', () => {
    // Spaces and brackets aside.
    const spacing = (name) => cleanName(name).replace(/[\s()]/g, '')
    const otherNames = products.filter((product) => {
      const posName = posNames.get(product.id)
      // Without a count, and cartons and packs, as before: the 22 Nov name when it is the same.
      if (!readCount(posName) || product.pickupOnly) {
        return (
          product.name !== displayName(posName, websiteNames[product.id]) &&
          product.name !== cleanName(posName)
        )
      }
      return (
        spacing(product.name) !== spacing(posName) &&
        // Three factors or more can also drop down to one piece ("12 * 24 * 25 جم" -> "25 جم").
        ![1, 2, 3, 4].some(
          (drop) =>
            spacing(product.name) === spacing(stripCount(posName, drop)),
        )
      )
    })
    expect(otherNames).toEqual([])
    expect(posNames.get('1030021')).toBe('حليب نيدو بودرة 6 * 1800 جم')
    expect(byId.get('1030021').name).toBe('حليب نيدو بودرة 1800 جم')
    expect(posNames.get('0052272')).toBe('مكرونة رجوة خواتم صغيرة 20*400 جم')
    expect(byId.get('0052272').name).toBe('مكرونة رجوة خواتم صغيرة 400 جم')
    // Three factors: the inner pack stays unless the price fits one piece (1.50 SAR is one 25 g roll).
    expect(byId.get('0047504').name).toBe('هاريبو روليت 25 جم')
  })

  it('never drop the count of a name that says كرتون', () => {
    const withoutCount = products.filter((product) => {
      const count = readCount(posNames.get(product.id))
      return (
        hasCartonWord(product.name) &&
        count &&
        !product.name.includes(count.text)
      )
    })
    expect(withoutCount).toEqual([])
    // The Indomie cartons of 40 packs, whose 22 Nov names had lost the "40 *".
    for (const id of ['1080019', '1080020', '1080021', '1080022', '1080023']) {
      expect(byId.get(id).name, id).toMatch(/كرتون صغير 40\*7[05] جم$/)
    }
  })

  it('mark cartons and packs pickup only: by POS unit, by the word كرتون, and by data/pickup-only.json', () => {
    const units = new Map(
      branchItems.flatMap(({ items }) =>
        items.map((item) => [item.id, item.unit]),
      ),
    )
    const pickupOnly = products.filter((product) => product.pickupOnly)
    expect(pickupOnly.length).toBeGreaterThan(50)
    // The products the rules pick, and the ones whose price is for a whole carton of 12 or more
    // (their name keeps the count).
    for (const product of products) {
      const posName = posNames.get(product.id)
      const byRules = isPickupOnly({ ...product, posName }, pickupOverrides)
      if (byRules) expect(product.pickupOnly, product.id).toBe(true)
      if (product.pickupOnly && !byRules) {
        expect(
          readCount(product.name)?.count,
          product.id,
        ).toBeGreaterThanOrEqual(12)
      }
    }
    expect(units.get('1060381')).toBe('كرتون')
    expect(byId.get('1060381').pickupOnly).toBe(true)
    expect(byId.get('1080021').pickupOnly).toBe(true)
    // A single bottle of laban "in a carton" (كرتوني) is delivered.
    expect(byId.get('1030255').pickupOnly).toBeUndefined()
    expect(pickupOverrides).toEqual({
      add: expect.any(Array),
      remove: expect.any(Array),
    })
  })

  it('feature no pickup-only product: a single Indomie cup instead of the carton', () => {
    expect(catalog.featured.filter((product) => product.pickupOnly)).toEqual([])
    expect(featuredIds).toContain('1080100')
    expect(featuredIds).not.toContain('1080021')
    expect(byId.get('1080100').name).toBe('اندومي خضار كوب 60 جم')
  })

  it('carry the questions of the price review, kept out of the counts and the featured list', () => {
    const reviewed = products.filter((product) => product.review)
    expect(reviewed.length).toBeGreaterThan(100)
    const kinds = new Set(reviewed.map((product) => product.review.kind))
    expect([...kinds].sort()).toEqual(['carton_count', 'price'])
    for (const { review, id } of reviewed) {
      if (review.kind === 'price') {
        expect(['sameName', 'branchGap', 'veryHigh'], id).toContain(
          review.reason,
        )
      } else {
        expect(typeof review.important, id).toBe('boolean')
        expect(review.onePieceName, id).toBeTruthy()
        // No carton question hides the product. The important ones whose price leans to one piece
        // show the one-piece name now; the others keep the count.
        expect(review.hideUntilAnswered, id).toBeUndefined()
        if (review.shownAs === 'onePiece') {
          expect(review.important, id).toBe(true)
          expect(byId.get(id).name, id).toBe(review.onePieceName)
          expect(review.wholePackName, id).toMatch(/\d\s*\*/)
          expect(byId.get(id).pickupOnly, id).toBeUndefined()
        } else {
          expect(review.onePieceName, id).not.toBe(byId.get(id).name)
          expect(review.wholePackName, id).toBeUndefined()
        }
        if (review.pickupFromCount)
          expect(byId.get(id).pickupOnly, id).toBe(true)
      }
    }
    // Only a flagged price waits for an answer: it is not counted and not featured; the carton
    // questions stay on the site.
    expect(
      reviewed.filter((product) => product.review.hideUntilAnswered).length,
    ).toBe(reviewed.filter((product) => product.review.kind === 'price').length)
    const waiting = (product) => product.review?.hideUntilAnswered === true
    expect(catalog.featured.filter(waiting)).toEqual([])
    for (const category of catalog.categories) {
      const list = readJson(`public/data/${category.dataFile}`)
      for (const branchId of Object.keys(category.counts)) {
        expect(
          list.filter(
            (product) =>
              !waiting(product) && product.prices[branchId] !== undefined,
          ).length,
          `${category.id} ${branchId}`,
        ).toBe(category.counts[branchId])
      }
    }
    // The panel's counter reads the list of codes.
    expect(readJson('public/data/review.json').ids).toEqual(
      reviewed.map((product) => product.id).sort(),
    )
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
