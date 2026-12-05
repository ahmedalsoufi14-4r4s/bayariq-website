import { describe, expect, it } from 'vitest'
import {
  CATCH_ALL,
  chooseCategory,
  displayName,
  isNafhatBun,
  isNotAProduct,
  isShown,
  matchRule,
  mergeBranches,
  nameKey,
  unitKey,
} from './branchItems.js'

const item = (fields) => ({
  id: '1',
  posCode: '1',
  name: 'منتج',
  unit: 'حبة',
  posGroup: 'سوبر ماركت',
  price: 10,
  inStock: true,
  category: null,
  categorySource: null,
  ...fields,
})

describe('isShown', () => {
  it('shows an item only when it is in stock and has a price', () => {
    expect(isShown(item({}))).toBe(true)
    expect(isShown(item({ inStock: false }))).toBe(false)
    expect(isShown(item({ price: null }))).toBe(false)
  })
})

describe('mergeBranches', () => {
  it('makes one product per id, with the price of each branch that shows it', () => {
    const merged = mergeBranches([
      {
        branchId: 'kilo-14',
        items: [
          item({ id: 'a', price: 16.5 }),
          item({ id: 'b', price: 69 }),
          item({ id: 'c', price: null }),
        ],
      },
      {
        branchId: 'al-harazat',
        items: [
          item({ id: 'a', price: 16.5 }),
          item({ id: 'b', price: 72 }),
          item({ id: 'c', inStock: false }),
        ],
      },
    ])
    expect(merged.map(({ item: { id }, prices }) => [id, prices])).toEqual([
      ['a', { 'kilo-14': 16.5, 'al-harazat': 16.5 }],
      ['b', { 'kilo-14': 69, 'al-harazat': 72 }],
    ])
  })

  it('takes the price as it is: VAT is already in it and never added again', () => {
    const [{ prices }] = mergeBranches([
      {
        branchId: 'kilo-14',
        items: [item({ priceExVat: 14.35, price: 16.5 })],
      },
    ])
    expect(prices['kilo-14']).toBe(16.5)
  })
})

describe('names', () => {
  it('compares names without the carton count', () => {
    expect(nameKey('حليب نيدو بودرة 6 * 1800 جم')).toBe(
      nameKey('حليب نيدو بودرة 1800 جم'),
    )
    expect(nameKey('ميلكا ( الواح ) اوريو 100 غ * 22')).toBe(
      nameKey('ميلكا (الواح) اوريو 100 غ'),
    )
  })

  it('uses the website name when only the carton count differs', () => {
    expect(
      displayName('حليب نيدو بودرة 6 * 1800 جم', 'حليب نيدو بودرة 1800 جم'),
    ).toBe('حليب نيدو بودرة 1800 جم')
  })

  it('keeps the POS name, without tatweel, for another product or a new one', () => {
    expect(
      displayName('قشطة بوك بالعسل 24*160 جم', 'زبدة المراعي 100 جم'),
    ).toBe('قشطة بوك بالعسل 24*160 جم')
    expect(displayName('فطــائر  خضار 280 جم', undefined)).toBe(
      'فطائر خضار 280 جم',
    )
  })
})

describe('unitKey', () => {
  it('turns the POS unit into the key of the texts', () => {
    expect(unitKey('كيلو')).toBe('kg')
    expect(unitKey('ربطة')).toBe('bundle')
    expect(unitKey('كرتون')).toBe('carton')
    expect(unitKey('')).toBe('piece')
  })
})

describe('items that are not on the site', () => {
  it('leaves out deleted items, "assorted items" codes and names without letters', () => {
    expect(isNotAProduct('محذوف')).toBe(true)
    expect(isNotAProduct('اصناف متنوعة بيارق التوفيق')).toBe(true)
    expect(isNotAProduct('00')).toBe(true)
    expect(isNotAProduct('حليب المراعي')).toBe(false)
  })

  it('leaves out the Nafhat Bun section, and its products in other sections', () => {
    expect(isNafhatBun(item({ posGroup: 'قسم نفحة بن' }))).toBe(true)
    expect(isNafhatBun(item({ name: 'حنا يمني نفحة بن 250 جرام' }))).toBe(true)
    expect(isNafhatBun(item({ name: 'حنا يمني 250 جرام' }))).toBe(false)
  })
})

describe('chooseCategory', () => {
  const rules = [
    { category: 'personal-care', starts: ['زيت شعر', 'شامبو'] },
    { category: 'sweets', starts: [], contains: ['بسكويت'] },
    { category: 'oils', starts: ['زيت'] },
  ]
  const choose = (fields, attaraIds = new Set()) =>
    chooseCategory(item(fields), { attaraIds, rules })

  it('trusts the category of the 22 Nov data', () => {
    expect(
      choose({
        name: 'شامبو',
        category: 'dairy',
        categorySource: 'old data',
      }),
    ).toBe('dairy')
  })

  it('moves the Attara list into spices first', () => {
    expect(
      choose({ category: 'dairy', categorySource: 'old data' }, new Set(['1'])),
    ).toBe('spices')
  })

  it('uses the keyword rules before a suggested category, as whole words', () => {
    expect(
      choose({
        name: 'زيت شعر برشوت',
        category: 'oils',
        categorySource: 'first word',
      }),
    ).toBe('personal-care')
    expect(matchRule('زيتون اسود', rules)).toBe(null)
  })

  it('maps an old Nafhat Bun category, then uses the POS group', () => {
    expect(choose({ name: 'هيل', category: 'nb-spices' })).toBe('spices')
    expect(choose({ name: 'مليسة', posGroup: 'قسم العطارة و المكسرات' })).toBe(
      'spices',
    )
    expect(
      choose({ name: 'مزلاج باب', posGroup: 'خردوات / اواني منزلية' }),
    ).toBe('housewares')
  })

  it('reads a word anywhere in the name, then falls back to the catch-all', () => {
    expect(choose({ name: 'جولدن بسكويت هش' })).toBe('sweets')
    expect(choose({ name: 'منتج مجهول' })).toBe(CATCH_ALL)
  })
})
