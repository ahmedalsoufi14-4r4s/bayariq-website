import { describe, expect, it } from 'vitest'
import store from '../data/store.json'
import {
  applyPublicSettings,
  getDeliveryOffMessage,
  getDeliveryRules,
} from './storeSettings.js'

const ZONES = [{ maxKm: 2, fee: 7, time_ar: 'x', time_en: 'x' }]
const row = (id, changes = {}) => ({
  id,
  delivers: true,
  deliveryOffMessage: { ar: '', en: '' },
  hours: [{ days_ar: 'أ', days_en: 'a', time_ar: 'ب', time_en: 'b' }],
  zones: ZONES,
  minimumOrder: 30,
  freeFrom: 150,
  ...changes,
})
const find = (result, id) => result.branches.find((branch) => branch.id === id)

describe('applyPublicSettings', () => {
  it('without an answer keeps store.json, and gives every branch its rules', () => {
    const result = applyPublicSettings(store, null)
    expect(result.branches.map((branch) => branch.delivers)).toEqual(
      store.branches.map((branch) => branch.delivers),
    )
    for (const branch of result.branches) {
      expect(branch.delivery).toEqual({
        zones: store.delivery.zones,
        minimumOrder: store.delivery.minimumOrder,
        freeFrom: store.delivery.freeFrom,
      })
    }
    expect(result.delivery).toEqual(store.delivery)
  })

  it('puts the database values on the branches they are for', () => {
    const result = applyPublicSettings(store, {
      branches: [row('kilo-14', { delivers: false, minimumOrder: 40 })],
    })
    expect(find(result, 'kilo-14').delivers).toBe(false)
    expect(find(result, 'kilo-14').delivery.minimumOrder).toBe(40)
    expect(find(result, 'kilo-14').delivery.zones).toEqual(ZONES)
    expect(find(result, 'kilo-14').hours[0].days_en).toBe('a')
    // Another branch is not touched.
    expect(find(result, 'al-mahamid').delivery.minimumOrder).toBe(
      store.delivery.minimumOrder,
    )
  })

  it('ignores values that are not usable', () => {
    const result = applyPublicSettings(store, {
      branches: [
        row('kilo-14', {
          zones: [],
          freeFrom: null,
          hours: [],
          delivers: 'yes',
        }),
      ],
    })
    const branch = find(result, 'kilo-14')
    expect(branch.delivery.zones).toEqual(store.delivery.zones)
    expect(branch.delivery.freeFrom).toBe(store.delivery.freeFrom)
    expect(branch.hours).toEqual(
      store.branches.find((item) => item.id === 'kilo-14').hours,
    )
    expect(branch.delivers).toBe(true)
  })

  it('takes the store-wide rules from the first branch that delivers', () => {
    const result = applyPublicSettings(store, {
      branches: [
        row('al-mahamid', { delivers: false }),
        row('kilo-14', { freeFrom: 120 }),
      ],
    })
    expect(result.delivery.freeFrom).toBe(120)
    // The hours of delivery stay as written in store.json.
    expect(result.delivery.hours).toEqual(store.delivery.hours)
  })
})

describe('getDeliveryRules', () => {
  const result = applyPublicSettings(store, {
    branches: [
      row('kilo-14', { freeFrom: 120 }),
      row('al-harazat', { delivers: false, freeFrom: 999 }),
    ],
  })

  it('gives the branch its own rules when it delivers', () => {
    expect(getDeliveryRules(result, find(result, 'kilo-14')).freeFrom).toBe(120)
  })

  it('gives the store rules for no branch, or one that does not deliver', () => {
    expect(getDeliveryRules(result, null)).toBe(result.delivery)
    expect(getDeliveryRules(result, find(result, 'al-harazat'))).toBe(
      result.delivery,
    )
  })
})

describe('getDeliveryOffMessage', () => {
  it('gives the saved sentence in the language, or null for the usual one', () => {
    const branch = { deliveryOffMessage: { ar: 'قريبًا', en: '' } }
    expect(getDeliveryOffMessage(branch, 'ar')).toBe('قريبًا')
    expect(getDeliveryOffMessage(branch, 'en')).toBe(null)
    expect(getDeliveryOffMessage({}, 'ar')).toBe(null)
    expect(getDeliveryOffMessage(null, 'ar')).toBe(null)
  })
})
