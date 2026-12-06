import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  hashProducts,
  readSiteProducts,
  shortVersion,
  toSyncRows,
} from './productData.js'

function readJson(path) {
  return JSON.parse(
    readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8'),
  )
}

const milk = {
  id: '1030757',
  name: 'حليب المراعي طازج 2.85 لتر',
  category: 'dairy',
  unit: 'piece',
  prices: { 'kilo-14': 16.5, 'al-harazat': 17 },
  featured: true,
  image: 'images/products/1030757.webp',
}
const cartonOfWater = {
  id: '1040001-2',
  posCode: '1040001',
  name: 'مياه نوفا كرتون 40 * 330 مل',
  category: 'water',
  unit: 'carton',
  prices: { 'al-mahamid': 14 },
  pickupOnly: true,
}

describe('toSyncRows', () => {
  it('keeps what the database needs, keyed by the POS code the site uses as id', () => {
    expect(toSyncRows([milk])).toEqual([
      {
        posCode: '1030757',
        name: 'حليب المراعي طازج 2.85 لتر',
        category: 'dairy',
        unit: 'piece',
        pickupOnly: false,
        needsReview: false,
        pickupFromCount: false,
        prices: { 'al-harazat': 17, 'kilo-14': 16.5 },
      },
    ])
  })

  it('keeps the "-2" of a POS code used for two products, so both stay apart', () => {
    expect(toSyncRows([cartonOfWater])[0].posCode).toBe('1040001-2')
    expect(toSyncRows([cartonOfWater])[0].pickupOnly).toBe(true)
  })

  it('marks what waits for the panel’s review hidden (a flagged price), and only that', () => {
    const odd = {
      ...milk,
      review: { kind: 'price', reason: 'veryHigh', hideUntilAnswered: true },
    }
    const important = {
      ...milk,
      review: {
        kind: 'carton_count',
        important: true,
        onePieceName: 'x',
        shownAs: 'onePiece',
        wholePackName: 'x 2 * 1',
      },
    }
    const optional = {
      ...milk,
      review: { kind: 'carton_count', important: false, onePieceName: 'x' },
    }
    expect(toSyncRows([odd])[0].needsReview).toBe(true)
    // A carton question stays on the site while it waits, important or not.
    expect(toSyncRows([important])[0].needsReview).toBe(false)
    expect(toSyncRows([optional])[0].needsReview).toBe(false)
    expect(toSyncRows([milk])[0].needsReview).toBe(false)
  })

  it('marks a pack whose pickup-only mark comes only from its kept count', () => {
    const pack = {
      ...milk,
      pickupOnly: true,
      review: {
        kind: 'carton_count',
        important: true,
        onePieceName: 'x',
        pickupFromCount: true,
      },
    }
    expect(toSyncRows([pack])[0].pickupFromCount).toBe(true)
    expect(toSyncRows([milk])[0].pickupFromCount).toBe(false)
  })

  it('sorts the rows and the branch prices', () => {
    const rows = toSyncRows([milk, cartonOfWater])
    expect(rows.map((row) => row.posCode)).toEqual(['1030757', '1040001-2'])
    expect(Object.keys(rows[0].prices)).toEqual(['al-harazat', 'kilo-14'])
  })
})

describe('hashProducts', () => {
  it('gives the same hash for the same products in any order', () => {
    expect(hashProducts([milk, cartonOfWater])).toBe(
      hashProducts([cartonOfWater, milk]),
    )
  })

  it('changes when a price changes', () => {
    const cheaper = { ...milk, prices: { ...milk.prices, 'kilo-14': 16 } }
    expect(hashProducts([cheaper])).not.toBe(hashProducts([milk]))
  })

  it('changes when a product starts waiting for a price review', () => {
    const odd = {
      ...milk,
      review: { kind: 'price', reason: 'sameName', hideUntilAnswered: true },
    }
    expect(hashProducts([odd])).not.toBe(hashProducts([milk]))
  })

  it('does not change for a photo or a featured mark', () => {
    const { image, featured, ...plain } = milk
    expect(image && featured).toBeTruthy()
    expect(hashProducts([plain])).toBe(hashProducts([milk]))
  })

  it('has a short form of 12 characters', () => {
    expect(shortVersion(hashProducts([milk]))).toMatch(/^[0-9a-f]{12}$/)
  })
})

describe('the site files', () => {
  it('carry the hash of the products they hold (made by npm run products)', () => {
    const catalog = readJson('public/data/catalog.json')
    expect(catalog.dataHash).toBe(hashProducts(readSiteProducts(readJson)))
    expect(catalog.sourceVersion).toBe(shortVersion(catalog.dataHash))
    expect(catalog.source).toBe(readJson('data/product-source.json').source)
  })
})
