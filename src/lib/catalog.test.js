import { describe, expect, it } from 'vitest'
import {
  countPriceRanges,
  filterCatalog,
  findSimilar,
  getBrand,
  getSize,
  listBrands,
  rowProducts,
  sortProducts,
} from './catalog.js'

describe('getBrand', () => {
  it('skips the generic word at the start of a name', () => {
    expect(getBrand('حليب المراعي طازج 2.85 لتر')).toEqual({
      key: 'مراعي',
      label: 'المراعي',
    })
    expect(getBrand('جبنة بوك قابلة للدهن 500 جم')?.key).toBe('بوك')
    expect(getBrand('شاي ليبتون علامة صفراء 100 كيس')?.key).toBe('ليبتون')
  })

  it('takes a brand that comes first', () => {
    expect(getBrand('نادك لبن قليل الدسم 1 لتر')?.key).toBe('نادك')
    expect(getBrand('المراعي كريمة حامضة 200 جم')?.key).toBe('مراعي')
  })

  it('treats "المراعي" and "مراعي" as one brand', () => {
    expect(getBrand('عصير مراعي برتقال 300 مل')?.key).toBe(
      getBrand('حليب المراعي 1 لتر')?.key,
    )
  })

  it('keeps two-word brands that start with "ابو"', () => {
    expect(getBrand('رز ابو كاس مزة بسمتي 5 كيلو')).toEqual({
      key: 'ابو كاس',
      label: 'ابو كاس',
    })
  })

  it('finds none when the start of the name is only generic words', () => {
    expect(getBrand('صحون حلا ذهبيه بغطاء شفاف 7 حبه')).toBeNull()
    expect(getBrand('2 × 3')).toBeNull()
  })
})

describe('listBrands', () => {
  const products = [
    { name: 'حليب المراعي 1 لتر' },
    { name: 'لبن المراعي 2 لتر' },
    { name: 'عصير مراعي برتقال' },
    { name: 'حليب نادك 1 لتر' },
    { name: 'لبن نادك 1 لتر' },
    { name: 'صحون ذهبيه' },
  ]

  it('keeps brands with at least 3 products, the biggest first, written the common way', () => {
    expect(listBrands(products)).toEqual([
      { key: 'مراعي', label: 'المراعي', count: 3 },
    ])
    expect(listBrands(products, 2).map((brand) => brand.key)).toEqual([
      'مراعي',
      'نادك',
    ])
  })
})

describe('getSize', () => {
  it('reads the size printed in a name', () => {
    expect(getSize('حليب المراعي طازج 2.85 لتر')).toBe('2.85 لتر')
    expect(getSize('جبنة كرافت علب كبير مفتاح 190 جرام')).toBe('190 جرام')
    expect(getSize('رز ابو كاس 5 كيلو')).toBe('5 كيلو')
    expect(getSize('زيت اللوز المر 125جم')).toBe('125 جم')
  })

  it('writes packs with ×', () => {
    expect(getSize('جبنة مثلثات المراعي 8*24*120 جم')).toBe('8 × 24 × 120 جم')
    expect(getSize('شاي ربيع الأقوى 24 * 25 خيط')).toBe('24 × 25 خيط')
  })

  it('takes the last size and ignores units inside other words', () => {
    expect(getSize('زبادي 2+1مجانا * 160 مل')).toBe('160 مل')
    expect(getSize('جمبري مقشر')).toBeNull()
    expect(getSize('طاوه')).toBeNull()
  })
})

describe('sortProducts', () => {
  const plain = { id: 'plain', name: 'ب', price: 5 }
  const photo = { id: 'photo', name: 'أ', price: 20, image: 'x.webp' }
  const featured = { id: 'featured', name: 'ج', price: 10, featured: true }
  const noPrice = { id: 'noPrice', name: 'د', price: null }
  const list = [plain, noPrice, photo, featured]
  const ids = (items) => items.map((item) => item.id)

  it('puts featured products first, then the ones with a photo, by default', () => {
    expect(ids(sortProducts(list, 'featured'))).toEqual([
      'featured',
      'photo',
      'plain',
      'noPrice',
    ])
  })

  it('sorts by price both ways, products without a price last', () => {
    expect(ids(sortProducts(list, 'price-low'))).toEqual([
      'plain',
      'featured',
      'photo',
      'noPrice',
    ])
    expect(ids(sortProducts(list, 'price-high'))).toEqual([
      'photo',
      'featured',
      'plain',
      'noPrice',
    ])
  })

  it('sorts by name in Arabic order, and never changes the list it gets', () => {
    expect(ids(sortProducts(list, 'name'))).toEqual([
      'photo',
      'plain',
      'featured',
      'noPrice',
    ])
    expect(ids(list)).toEqual(['plain', 'noPrice', 'photo', 'featured'])
  })
})

describe('price ranges and filters', () => {
  const products = [
    { id: 'a', name: 'حليب المراعي', price: 6 },
    { id: 'b', name: 'لبن المراعي', price: 14.5 },
    { id: 'c', name: 'عصير مراعي', price: 10 },
    { id: 'd', name: 'حليب نادك', price: 120 },
    { id: 'e', name: 'حليب نادك بودرة', price: null },
  ]
  const ids = (items) => items.map((item) => item.id)

  it('counts the products of each range, leaving out empty ranges', () => {
    expect(
      countPriceRanges(products).map(({ id, count }) => [id, count]),
    ).toEqual([
      ['0-10', 1],
      ['10-25', 2],
      ['100-', 1],
    ])
  })

  it('keeps the chosen brands and the chosen price range', () => {
    expect(ids(filterCatalog(products, {}))).toEqual(['a', 'b', 'c', 'd', 'e'])
    expect(ids(filterCatalog(products, { brandKeys: ['نادك'] }))).toEqual([
      'd',
      'e',
    ])
    expect(ids(filterCatalog(products, { priceRange: '10-25' }))).toEqual([
      'b',
      'c',
    ])
    expect(
      ids(
        filterCatalog(products, { brandKeys: ['مراعي'], priceRange: '0-10' }),
      ),
    ).toEqual(['a'])
  })
})

describe('findSimilar', () => {
  it('gives the same brand first, then the rest of the category, without the product', () => {
    const milk = { id: 'milk', name: 'حليب المراعي 1 لتر', price: 6 }
    const products = [
      milk,
      { id: 'nadec', name: 'حليب نادك 1 لتر', price: 6 },
      { id: 'laban', name: 'لبن المراعي 1 لتر', price: 6 },
      { id: 'cream', name: 'قشطة المراعي', price: 5, featured: true },
    ]
    expect(findSimilar(milk, products, 3).map((item) => item.id)).toEqual([
      'cream',
      'laban',
      'nadec',
    ])
    expect(findSimilar(milk, products, 1)).toHaveLength(1)
  })
})

describe('rowProducts', () => {
  const products = [
    { id: 'plain', name: 'لبن', price: 3 },
    {
      id: 'photo',
      name: 'جبنة',
      price: 9,
      image: 'images/products/photo.webp',
    },
    { id: 'featured', name: 'حليب', price: 7, featured: true },
    { id: 'other', name: 'زبادي', price: 2 },
  ]

  it('leaves out the products another row already shows, best ones first', () => {
    expect(
      rowProducts(products, new Set(['featured']), 3).map((item) => item.id),
    ).toEqual(['photo', 'plain', 'other'])
  })

  it('never shows a product twice across rows', () => {
    const firstRow = rowProducts(products, new Set(), 2)
    const shown = new Set(firstRow.map((item) => item.id))
    const secondRow = rowProducts(products, shown, 10)
    const all = [...firstRow, ...secondRow].map((item) => item.id)
    expect(new Set(all).size).toBe(all.length)
    expect(all).toHaveLength(products.length)
  })
})
