import { describe, expect, it } from 'vitest'
import store from '../data/store.json'
import ar from '../i18n/ar.json'
import en from '../i18n/en.json'
import {
  formatPaymentMethods,
  getChangeNotes,
  getMostToPay,
} from './payment.js'

const delivery = {
  zones: [
    { maxKm: 3, fee: 5 },
    { maxKm: 5, fee: 10 },
  ],
}
const notes = [50, 100, 200, 500]

describe('the payment rules of the store', () => {
  it('are cash or card, with change from 50, 100, 200 or 500', () => {
    expect(store.payment).toEqual({
      methods: ['cash', 'card'],
      changeNotes: [50, 100, 200, 500],
    })
  })
})

describe('getMostToPay', () => {
  it('adds the delivery fee, or nothing for pickup and free delivery', () => {
    expect(getMostToPay({ total: 40, fee: 5, delivery })).toBe(45)
    expect(getMostToPay({ total: 40, fee: 0, delivery })).toBe(40)
  })

  it('adds the highest fee while the fee still depends on the distance', () => {
    expect(getMostToPay({ total: 40, fee: null, delivery })).toBe(50)
  })
})

describe('getChangeNotes', () => {
  it('offers only the notes larger than the amount', () => {
    expect(getChangeNotes(45, notes)).toEqual([50, 100, 200, 500])
    expect(getChangeNotes(120.5, notes)).toEqual([200, 500])
  })

  it('leaves out a note of exactly the amount: that is the exact amount', () => {
    expect(getChangeNotes(100, notes)).toEqual([200, 500])
  })

  it('offers none above the largest note', () => {
    expect(getChangeNotes(500, notes)).toEqual([])
    expect(getChangeNotes(730, notes)).toEqual([])
  })
})

describe('formatPaymentMethods', () => {
  it('joins the methods with "or" in each language', () => {
    expect(formatPaymentMethods(['cash', 'card'], ar.payment, 'ar')).toBe(
      'كاش أو شبكة',
    )
    expect(formatPaymentMethods(['cash', 'card'], en.payment, 'en')).toBe(
      'Cash or Card',
    )
  })
})
