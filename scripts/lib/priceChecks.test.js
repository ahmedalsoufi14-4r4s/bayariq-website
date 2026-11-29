import { describe, expect, it } from 'vitest'
import {
  findBranchPriceGaps,
  findPackPrices,
  findSameNameDifferentPrices,
  findVeryHighPrices,
  readPack,
} from './priceChecks.js'

const product = (id, name, prices, category = 'dairy') => ({
  id,
  name,
  category,
  prices,
})

describe('findSameNameDifferentPrices', () => {
  it('flags every product of a name with clearly different prices in one branch', () => {
    const products = [
      product('a', 'زبادي المراعي 170 جم', { 'kilo-14': 2 }),
      product('b', 'زبادي المراعي 6 * 170 جم', { 'kilo-14': 12 }),
      product('c', 'لبن 1 لتر', { 'kilo-14': 7 }),
      product('d', 'لبن 1 لتر', { 'kilo-14': 7.5 }),
    ]
    expect(findSameNameDifferentPrices(products).sort()).toEqual(['a', 'b'])
  })

  it('does not compare prices of different branches', () => {
    const products = [
      product('a', 'زبادي', { 'kilo-14': 2 }),
      product('b', 'زبادي', { 'al-harazat': 12 }),
    ]
    expect(findSameNameDifferentPrices(products)).toEqual([])
  })
})

describe('findBranchPriceGaps', () => {
  it('flags a product that costs three times as much in one branch', () => {
    const products = [
      product('a', 'جاروف', { 'kilo-14': 18, 'al-harazat': 180 }),
      product('b', 'نيدو', { 'kilo-14': 69, 'al-harazat': 72 }),
    ]
    expect(findBranchPriceGaps(products)).toEqual(['a'])
  })
})

describe('findVeryHighPrices', () => {
  it('flags a price ten times the usual price of similar products, from 100 SAR', () => {
    const products = [
      ...['1', '2', '3', '4', '5'].map((id) =>
        product(id, `جبنة ${id}`, { 'kilo-14': 15 }),
      ),
      product('high', 'جبنة كبيرة', { 'kilo-14': 300 }),
    ]
    expect(findVeryHighPrices(products)).toEqual(['high'])
  })
})

describe('pack counts', () => {
  it('reads the carton count and the size of one piece', () => {
    expect(readPack('رز 4 * 10 كجم')).toEqual({
      count: 4,
      size: 10,
      kind: 'kg',
    })
    expect(readPack('سكر 5 كجم')).toBe(null)
  })

  it('lists a pack whose price looks like one piece', () => {
    const similar = ['1', '2', '3', '4', '5'].map((id) =>
      product(id, `جبنة ${id} 500 جم`, { 'kilo-14': 15 }),
    )
    const rows = findPackPrices([
      ...similar,
      product('pack', 'جبنة 6 * 500 جم', { 'kilo-14': 16 }),
    ])
    expect(rows.map((row) => row.product.id)).toEqual(['pack'])
  })
})
