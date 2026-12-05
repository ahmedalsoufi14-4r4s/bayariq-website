import { describe, expect, it } from 'vitest'
import { prepareProducts } from './productSearch.js'
import { suggestProducts, toWesternDigits } from './pickerSearch.js'

const products = prepareProducts([
  { id: '1030757', name: 'حليب المراعي كامل الدسم 1 لتر', prices: {} },
  { id: '1030758', name: 'حليب نادك قليل الدسم', prices: {} },
  { id: '0049163', name: 'أرز بسمتي أبيض 5 كجم', prices: {} },
  { id: '2000001-2', posCode: '2000001', name: 'شاي ربيع 100 كيس', prices: {} },
  { id: '3000000', name: 'مناديل 1030757 خاصة', prices: {} },
])

const ids = (answer) => answer.products.map((product) => product.id)

describe('suggestProducts', () => {
  it('waits for two letters', () => {
    expect(suggestProducts(products, '')).toEqual({ products: [], total: 0 })
    expect(suggestProducts(products, 'ح')).toEqual({ products: [], total: 0 })
    expect(suggestProducts(products, ' ح ')).toEqual({ products: [], total: 0 })
    expect(ids(suggestProducts(products, 'حل'))).toEqual(['1030757', '1030758'])
  })

  it('ignores the Arabic letter variants and diacritics, like the shop search', () => {
    expect(ids(suggestProducts(products, 'ارز'))).toEqual(['0049163'])
    expect(ids(suggestProducts(products, 'أرزّ'))).toEqual(['0049163'])
    expect(ids(suggestProducts(products, 'شاى'))).toEqual(['2000001-2'])
  })

  it('finds a product by its English search word', () => {
    expect(ids(suggestProducts(products, 'milk'))).toEqual([
      '1030757',
      '1030758',
    ])
  })

  it('finds a product by its whole code, with Arabic digits too', () => {
    expect(ids(suggestProducts(products, '1030757'))[0]).toBe('1030757')
    expect(ids(suggestProducts(products, '١٠٣٠٧٥٧'))[0]).toBe('1030757')
  })

  it('puts the code match before a name that happens to contain the number', () => {
    expect(ids(suggestProducts(products, '1030757'))).toEqual([
      '1030757',
      '3000000',
    ])
  })

  it('finds a code typed in part only from 4 digits', () => {
    // The two codes first, then the product whose name has the number in it.
    expect(ids(suggestProducts(products, '10307'))).toEqual([
      '1030757',
      '1030758',
      '3000000',
    ])
    // Only a name containing "103" matches; no code is found by its first 3 digits.
    expect(ids(suggestProducts(products, '103'))).toEqual(['3000000'])
  })

  it('finds a product the POS gave a second id by its POS code', () => {
    expect(ids(suggestProducts(products, '2000001'))).toEqual(['2000001-2'])
  })

  it('gives at most the limit, and says how many matched', () => {
    const many = prepareProducts(
      Array.from({ length: 20 }, (_, index) => ({
        id: String(index),
        name: `حليب ${index}`,
        prices: {},
      })),
    )
    const answer = suggestProducts(many, 'حليب', 8)
    expect(answer.products).toHaveLength(8)
    expect(answer.total).toBe(20)
  })
})

describe('toWesternDigits', () => {
  it('turns Arabic digits into digits and leaves the rest', () => {
    expect(toWesternDigits('٠١٢٣٤٥٦٧٨٩ ab')).toBe('0123456789 ab')
  })
})
