import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MAPPING } from './mapping.js'
import {
  dropCostFields,
  mapItems,
  readField,
  recordKey,
  toNumber,
  withVat,
} from './mapItems.js'

// A made-up answer (fixtures/sample-items.json), shaped like mapping.js expects.
const answer = JSON.parse(
  readFileSync(
    new URL('./fixtures/sample-items.json', import.meta.url),
    'utf8',
  ),
)
const records = answer.data
const byCode = (items) => new Map(items.map((item) => [item.posCode, item]))

describe('reading fields', () => {
  it('follows dot paths and functions, and null means "not given"', () => {
    const record = {
      price: { amount: '6.50' },
      names: [{ lang: 'ar', text: 'حليب' }],
    }
    expect(readField(record, 'price.amount')).toBe('6.50')
    expect(readField(record, 'price.missing.deeper')).toBeUndefined()
    expect(
      readField(record, (r) => r.names.find((n) => n.lang === 'ar').text),
    ).toBe('حليب')
    expect(readField(record, null)).toBeUndefined()
  })

  it('reads numbers written in many ways', () => {
    expect(toNumber(6.5)).toBe(6.5)
    expect(toNumber(' 16.50 ')).toBe(16.5)
    expect(toNumber('١٦٫٥')).toBe(16.5)
    expect(toNumber('1,250.00')).toBe(1250)
    expect(toNumber('')).toBeNull()
    expect(toNumber('free')).toBeNull()
    expect(toNumber(null)).toBeNull()
  })
})

describe('cost fields', () => {
  it('are removed at every depth, and only their names are kept', () => {
    const dropped = new Set()
    const clean = dropCostFields(records[0], MAPPING, dropped)
    expect(JSON.stringify(clean)).not.toMatch(/cost|purchase|5\.1|4\.9/)
    expect([...dropped].sort()).toEqual(['cost_price', 'last_purchase_price'])
  })

  it('never reach an item or the diagnostics as values', () => {
    const { items, diagnostics } = mapItems(records, MAPPING)
    expect(JSON.stringify(items)).not.toMatch(/cost|purchase|5\.1|4\.9/)
    expect(diagnostics.droppedFields).toEqual([
      'cost_price',
      'last_purchase_price',
    ])
  })
})

describe('mapItems with the nested layout', () => {
  const { items, diagnostics } = mapItems(records, MAPPING)
  const items1 = byCode(items)

  it('gives one item per POS code with our branch ids', () => {
    expect(items.map((item) => item.posCode)).toEqual([
      '1001',
      '1002',
      '1003',
      '1004',
      '1005',
    ])
    expect(items1.get('1001')).toEqual({
      posCode: '1001',
      barcode: '6280000000011',
      nameAr: 'حليب طازج 1 لتر',
      nameEn: 'Fresh milk 1 L',
      unitRaw: 'حبة',
      unit: 'piece',
      categoryRaw: 'ألبان',
      branches: {
        'al-mahamid': { price: 6.5, priceWithVat: 6.5, quantity: 40 },
        'kilo-14': { price: 6.75, priceWithVat: 6.75, quantity: 12 },
      },
      offers: [],
    })
  })

  it('reads text numbers, units and the till’s offers', () => {
    const rice = items1.get('1003')
    expect(rice.branches['al-mahamid']).toEqual({
      price: 52,
      priceWithVat: 52,
      quantity: 7,
    })
    expect(rice.unit).toBe('piece')
    expect(rice.offers).toEqual([
      {
        branchId: 'al-mahamid',
        price: 47.5,
        priceWithVat: 47.5,
        from: '2026-12-01',
        to: '2026-12-31',
      },
    ])
    expect(items1.get('1002').unit).toBe('carton')
  })

  it('says what it could not map', () => {
    expect(diagnostics).toEqual({
      // 1003 has no English name, the record without a code no category; 7 of the 8 branch entries that are read have no offer.
      missingFields: {
        code: 1,
        nameEn: 2,
        category: 1,
        nameAr: 1,
        offerPrice: 7,
        offerFrom: 7,
        offerTo: 7,
      },
      unusedFields: ['branches[].shelf', 'color'],
      droppedFields: ['cost_price', 'last_purchase_price'],
      unknownBranches: { '09': 1 },
      unknownUnits: { صندوق: 1 },
      withoutCode: 1,
    })
  })
})

describe('VAT', () => {
  it('adds 15% only when the API’s prices are without it', () => {
    expect(withVat(10, MAPPING)).toBe(10)
    const without = { ...MAPPING, pricesIncludeVat: false }
    expect(withVat(10, without)).toBe(11.5)
    expect(withVat(6.75, without)).toBe(7.76)
    expect(withVat(null, without)).toBeNull()
    const milk = mapItems(records, without).items[0]
    expect(milk.branches['kilo-14']).toEqual({
      price: 6.75,
      priceWithVat: 7.76,
      quantity: 12,
    })
  })
})

describe('mapItems with one row per item and branch', () => {
  const mapping = {
    ...MAPPING,
    layout: 'rowPerBranch',
    fields: { ...MAPPING.fields, branches: null, branch: 'store' },
  }
  const rows = [
    {
      item_code: '1001',
      name_ar: 'حليب',
      unit: 'حبة',
      store: '01',
      price: 6.5,
      quantity: 3,
      cost: 4,
    },
    {
      item_code: '1001',
      name_ar: 'حليب',
      unit: 'حبة',
      store: '02',
      price: 6.75,
      quantity: 0,
    },
    {
      item_code: '1002',
      name_ar: 'مياه',
      unit: 'كرتون',
      store: '03',
      price: 14,
      quantity: 9,
    },
  ]

  it('puts the rows of one item together', () => {
    const { items, diagnostics } = mapItems(rows, mapping)
    expect(items).toHaveLength(2)
    expect(items[0].branches).toEqual({
      'al-mahamid': { price: 6.5, priceWithVat: 6.5, quantity: 3 },
      'kilo-14': { price: 6.75, priceWithVat: 6.75, quantity: 0 },
    })
    expect(diagnostics.droppedFields).toEqual(['cost'])
  })

  it('keys a record by its item, or by item and branch for this layout', () => {
    expect(recordKey(rows[0], mapping)).toBe('1001|01')
    expect(recordKey(records[0], MAPPING)).toBe('1001')
  })
})
