import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import categories from '../../../src/data/categories.json' with { type: 'json' }
import store from '../../../src/data/store.json' with { type: 'json' }
import { MAPPING } from './mapping.js'
import { mapItems } from './mapItems.js'
import { looksLikeCarton, shownPrices, toProducts } from './toProducts.js'

const answer = JSON.parse(
  readFileSync(
    new URL('./fixtures/sample-items.json', import.meta.url),
    'utf8',
  ),
)

const build = (mapping = MAPPING) =>
  toProducts(mapItems(answer.data, mapping).items, {
    current: new Map([['1001', { category: 'dairy' }]]),
    photoIds: new Set(['1001']),
    mapping,
  })

describe('toProducts', () => {
  it('gives the shape every source gives, keyed by the POS code', () => {
    expect(build()).toEqual([
      {
        id: '1001',
        name: 'حليب طازج 1 لتر',
        category: 'dairy',
        unit: 'piece',
        prices: { 'al-mahamid': 6.5, 'kilo-14': 6.75 },
        image: 'images/products/1001.webp',
      },
      {
        id: '1002',
        name: 'مياه كرتون 40 * 330 مل',
        category: 'other',
        unit: 'carton',
        // Al Hamdaniyah has -2 in stock: not sold there now.
        prices: { 'al-mahamid': 14 },
        pickupOnly: true,
      },
      {
        id: '1003',
        name: 'أرز بسمتي 5 كيلو',
        category: 'other',
        unit: 'piece',
        prices: { 'al-mahamid': 52 },
      },
      {
        id: '1004',
        name: 'صابون يدين 500 مل',
        category: 'other',
        unit: 'piece',
        prices: { 'al-harazat': 3 },
      },
      // 1005 has no Arabic name: left out.
    ])
  })

  it('uses the mapping’s category first, and the prices with VAT', () => {
    const mapping = {
      ...MAPPING,
      pricesIncludeVat: false,
      categories: { ألبان: 'dairy', مياه: 'water' },
    }
    const [milk, water] = build(mapping)
    expect(milk.prices).toEqual({ 'al-mahamid': 7.48, 'kilo-14': 7.76 })
    expect(water.category).toBe('water')
  })

  it('only uses our category ids and branch ids', () => {
    const categoryIds = new Set(categories.map((category) => category.id))
    const branchIds = new Set(store.branches.map((branch) => branch.id))
    for (const product of build()) {
      expect(categoryIds.has(product.category)).toBe(true)
      for (const branchId of Object.keys(product.prices)) {
        expect(branchIds.has(branchId)).toBe(true)
      }
    }
  })
})

describe('the rules', () => {
  it('a branch sells an item in stock at a price above zero', () => {
    expect(
      shownPrices({
        branches: {
          a: { priceWithVat: 5, quantity: 1 },
          b: { priceWithVat: 5, quantity: 0 },
          c: { priceWithVat: 0, quantity: 9 },
          d: { priceWithVat: null, quantity: 9 },
          e: { priceWithVat: 5, quantity: null },
        },
      }),
    ).toEqual({ a: 5 })
  })

  it('cartons by unit or by the word كرتون, not "كرتوني"', () => {
    expect(looksLikeCarton({ unit: 'pack', nameAr: 'بيبسي' })).toBe(true)
    expect(
      looksLikeCarton({ unit: 'piece', nameAr: 'اندومي كرتون صغير' }),
    ).toBe(true)
    expect(looksLikeCarton({ unit: 'piece', nameAr: 'كيس كرتوني' })).toBe(false)
  })
})
