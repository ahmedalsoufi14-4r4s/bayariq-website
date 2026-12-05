import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import ar from '../i18n/ar.json'
import en from '../i18n/en.json'
import {
  ORDER_ERROR_CODES,
  ORDER_LIMITS,
  buildOrderPayload,
  normalizePhone,
  validateOrder,
} from './orderValidation.js'

const mahamid = { id: 'al-mahamid', delivers: true }
const harazat = { id: 'al-harazat', delivers: false }

const milk = { id: '1030757', pickupOnly: false }
const waterCarton = { id: '1040111', pickupOnly: true }

const customer = {
  name: ' أحمد ',
  phone: '055 123 4567',
  district: 'المحاميد',
  time: '',
  notes: '',
  payment: 'cash',
  change: '100',
  website: '',
}

function order(changes = {}) {
  return {
    ...buildOrderPayload({
      lines: [{ product: milk, quantity: 2, isAvailable: true }],
      extraItems: '',
      customer,
      method: 'pickup',
      branchId: 'al-mahamid',
      language: 'ar',
    }),
    ...changes,
  }
}

describe('normalizePhone', () => {
  it('turns every usual way of writing a Saudi mobile into 9665XXXXXXXX', () => {
    for (const phone of [
      '0551234567',
      '055 123 4567',
      '551234567',
      '+966 55 123 4567',
      '00966551234567',
      '966-55-123-4567',
      '٠٥٥١٢٣٤٥٦٧',
      '۰۵۵۱۲۳۴۵۶۷',
    ]) {
      expect(normalizePhone(phone)).toBe('966551234567')
    }
  })

  it('refuses landlines, short numbers and other countries', () => {
    for (const phone of [
      '0126123456',
      '055123456',
      '+971501234567',
      '',
      null,
    ]) {
      expect(normalizePhone(phone)).toBe(null)
    }
  })
})

describe('buildOrderPayload', () => {
  it('sends the POS code and quantity of each product, and the customer details', () => {
    expect(order()).toEqual({
      branchId: 'al-mahamid',
      mode: 'pickup',
      name: 'أحمد',
      phone: '055 123 4567',
      district: 'المحاميد',
      time: '',
      notes: '',
      extraItems: '',
      payment: 'cash',
      change: 100,
      distanceKm: null,
      locationUrl: null,
      language: 'ar',
      items: [{ posCode: '1030757', quantity: 2 }],
      website: '',
    })
  })

  it('leaves out what the branch does not sell, and cartons from a delivery', () => {
    const payload = buildOrderPayload({
      lines: [
        { product: milk, quantity: 1, isAvailable: true },
        { product: waterCarton, quantity: 1, isAvailable: true },
        { product: { id: 'gone' }, quantity: 1, isAvailable: false },
      ],
      customer,
      method: 'delivery',
      branchId: 'al-mahamid',
      distanceKm: 2.5,
      locationUrl: 'https://www.google.com/maps?q=21.4,39.3',
      language: 'en',
    })
    expect(payload.items).toEqual([{ posCode: '1030757', quantity: 1 }])
    expect(payload.distanceKm).toBe(2.5)
  })

  it('keeps cartons in a pickup, and never sends a location with one', () => {
    const payload = buildOrderPayload({
      lines: [{ product: waterCarton, quantity: 3, isAvailable: true }],
      customer,
      method: 'pickup',
      branchId: 'al-mahamid',
      distanceKm: 2,
      locationUrl: 'https://www.google.com/maps?q=1,2',
    })
    expect(payload.items).toEqual([{ posCode: '1040111', quantity: 3 }])
    expect(payload.locationUrl).toBe(null)
  })

  it('says "exact" for a card, or for cash with the exact amount', () => {
    const card = { ...customer, payment: 'card', change: '500' }
    expect(order().change).toBe(100)
    expect(
      buildOrderPayload({ lines: [], customer: card, method: 'pickup' }).change,
    ).toBe('exact')
  })
})

describe('validateOrder', () => {
  it('finds nothing wrong in a good order', () => {
    expect(validateOrder(order(), mahamid)).toEqual([])
  })

  it('refuses at once when the hidden honeypot field is filled', () => {
    expect(validateOrder(order({ website: 'spam' }), mahamid)).toEqual([
      'order_refused',
    ])
  })

  it('names each problem with the database code', () => {
    expect(validateOrder(order({ phone: '123' }), mahamid)).toEqual([
      'invalid_phone',
    ])
    expect(validateOrder(order({ name: '' }), mahamid)).toEqual([
      'invalid_name',
    ])
    expect(
      validateOrder(
        order({ notes: 'x'.repeat(ORDER_LIMITS.notes + 1) }),
        mahamid,
      ),
    ).toEqual(['text_too_long'])
    expect(validateOrder(order(), harazat)).toEqual(['unknown_branch'])
    expect(
      validateOrder(
        order({ branchId: 'al-harazat', mode: 'delivery' }),
        harazat,
      ),
    ).toEqual(['branch_does_not_deliver'])
    expect(validateOrder(order({ items: [] }), mahamid)).toEqual([
      'empty_order',
    ])
    expect(
      validateOrder(
        order({ items: [{ posCode: 'a', quantity: 1.5 }] }),
        mahamid,
      ),
    ).toEqual(['invalid_quantity'])
    expect(
      validateOrder(
        order({
          items: [
            { posCode: 'a', quantity: 1 },
            { posCode: 'a', quantity: 2 },
          ],
        }),
        mahamid,
      ),
    ).toEqual(['invalid_items'])
    expect(validateOrder(order({ change: 70 }), mahamid)).toEqual([
      'invalid_change',
    ])
    expect(validateOrder(order({ payment: 'later' }), mahamid)).toEqual([
      'invalid_payment',
    ])
  })

  it('accepts an order of only unlisted items written in the box', () => {
    expect(
      validateOrder(order({ items: [], extraItems: 'خبز تميس' }), mahamid),
    ).toEqual([])
  })

  it('stops at 99 of one product and 100 lines', () => {
    expect(
      validateOrder(
        order({ items: [{ posCode: 'a', quantity: 100 }] }),
        mahamid,
      ),
    ).toEqual(['invalid_quantity'])
    const lines = Array.from({ length: 101 }, (_, index) => ({
      posCode: String(index),
      quantity: 1,
    }))
    expect(validateOrder(order({ items: lines }), mahamid)).toEqual([
      'too_many_items',
    ])
  })
})

describe('ORDER_ERROR_CODES', () => {
  it('lists exactly the codes place_order raises', () => {
    const sql = readFileSync(
      new URL(
        '../../supabase/migrations/20261205120100_functions.sql',
        import.meta.url,
      ),
      'utf8',
    )
    const placeOrder = sql.slice(
      sql.indexOf('create function public.place_order'),
      sql.indexOf('create function public.set_order_status'),
    )
    const raised = [...placeOrder.matchAll(/raise exception '([a-z_]+)'/g)].map(
      (match) => match[1],
    )
    expect(new Set(raised)).toEqual(new Set(ORDER_ERROR_CODES))
  })

  it('has a sentence for every code in both languages, and one for anything else', () => {
    for (const texts of [ar, en]) {
      expect(Object.keys(texts.order.errors).sort()).toEqual(
        [...ORDER_ERROR_CODES, 'unknown'].sort(),
      )
    }
  })
})
