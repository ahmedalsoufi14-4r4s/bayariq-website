import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import store from '../data/store.json'
import adminAr from '../i18n/admin.ar.json'
import adminEn from '../i18n/admin.en.json'
import {
  SETTINGS_ERROR_CODES,
  cleanBranchSettings,
  draftToSettings,
  isUsableDelivery,
  isUsableHours,
  settingsFromStore,
  settingsToDraft,
  validateBranchSettings,
} from './branchSettings.js'

const settings = (changes = {}) => ({
  delivers: true,
  deliveryOffMessage: { ar: '', en: '' },
  hours: [
    {
      days_ar: 'كل يوم',
      days_en: 'Every day',
      time_ar: '24 ساعة',
      time_en: '24 hours',
    },
  ],
  zones: [
    { maxKm: 3, fee: 5, time_ar: '10 دقائق', time_en: '10 minutes' },
    { maxKm: 5, fee: 10, time_ar: '15 دقيقة', time_en: '15 minutes' },
  ],
  minimumOrder: 20,
  freeFrom: 200,
  ...changes,
})
const zone = (maxKm, fee = 5) => ({
  maxKm,
  fee,
  time_ar: 'x',
  time_en: 'x',
})

describe('validateBranchSettings', () => {
  it('accepts the settings of every branch in store.json', () => {
    for (const branch of store.branches) {
      expect(validateBranchSettings(settingsFromStore(store, branch))).toBe(
        null,
      )
    }
  })

  it('refuses what is not an object, and a delivers that is not true or false', () => {
    expect(validateBranchSettings(null)).toBe('invalid_settings')
    expect(validateBranchSettings('x')).toBe('invalid_settings')
    expect(validateBranchSettings(settings({ delivers: 'yes' }))).toBe(
      'invalid_delivers',
    )
    expect(validateBranchSettings(settings({ delivers: undefined }))).toBe(
      'invalid_delivers',
    )
  })

  it('limits the delivery-off message, and lets it be empty', () => {
    expect(
      validateBranchSettings(
        settings({ deliveryOffMessage: { ar: 'ا'.repeat(301), en: '' } }),
      ),
    ).toBe('invalid_message')
    expect(validateBranchSettings(settings({ deliveryOffMessage: {} }))).toBe(
      'invalid_message',
    )
  })

  it('needs 1 to 7 rows of hours with every text filled in', () => {
    expect(validateBranchSettings(settings({ hours: [] }))).toBe(
      'invalid_hours',
    )
    const row = settings().hours[0]
    expect(
      validateBranchSettings(settings({ hours: Array(8).fill(row) })),
    ).toBe('invalid_hours')
    expect(
      validateBranchSettings(settings({ hours: [{ ...row, time_en: '  ' }] })),
    ).toBe('invalid_hours')
  })

  it('needs 1 to 5 zones, each reaching further than the one before', () => {
    const bad = (zones) => validateBranchSettings(settings({ zones }))
    expect(bad([])).toBe('invalid_zones')
    expect(bad([zone(1), zone(2), zone(3), zone(4), zone(5), zone(6)])).toBe(
      'invalid_zones',
    )
    expect(bad([zone(3), zone(3)])).toBe('invalid_zones')
    expect(bad([zone(5), zone(3)])).toBe('invalid_zones')
    expect(bad([zone(0)])).toBe('invalid_zones')
    expect(bad([zone(51)])).toBe('invalid_zones')
    expect(bad([zone(3, -1)])).toBe('invalid_zones')
    expect(bad([zone(3, 101)])).toBe('invalid_zones')
    expect(bad([{ ...zone(3), maxKm: '3' }])).toBe('invalid_zones')
    expect(bad([{ ...zone(3), time_ar: '' }])).toBe('invalid_zones')
    expect(bad([zone(3, 0)])).toBe(null)
  })

  it('checks the minimum order and the free-delivery amount', () => {
    const bad = (changes) => validateBranchSettings(settings(changes))
    expect(bad({ minimumOrder: -1 })).toBe('invalid_minimum')
    expect(bad({ minimumOrder: 10001 })).toBe('invalid_minimum')
    expect(bad({ minimumOrder: '20' })).toBe('invalid_minimum')
    expect(bad({ minimumOrder: 0 })).toBe(null)
    expect(bad({ freeFrom: null })).toBe('invalid_free_from')
    expect(bad({ freeFrom: 0 })).toBe('invalid_free_from')
    // Free delivery below the minimum would make no sense.
    expect(bad({ minimumOrder: 50, freeFrom: 49 })).toBe('invalid_free_from')
    expect(bad({ minimumOrder: 50, freeFrom: 50 })).toBe(null)
  })
})

describe('the error codes', () => {
  it('are exactly the ones the SQL function can raise', () => {
    const sql = readFileSync(
      new URL(
        '../../supabase/migrations/20261205150000_branch_settings.sql',
        import.meta.url,
      ),
      'utf8',
    )
    const raised = [
      ...sql.matchAll(/(?:raise exception|return) '([a-z_]+)'/g),
    ].map((match) => match[1])
    expect([...new Set(raised)].sort()).toEqual(
      [...SETTINGS_ERROR_CODES].sort(),
    )
  })
})

describe('cleanBranchSettings', () => {
  it('trims every text and leaves the numbers', () => {
    const clean = cleanBranchSettings(
      settings({
        deliveryOffMessage: { ar: ' مرحبا ', en: ' hi ' },
        hours: [{ ...settings().hours[0], days_ar: '  كل يوم ' }],
        zones: [{ ...zone(3), time_en: ' soon ' }],
      }),
    )
    expect(clean.deliveryOffMessage).toEqual({ ar: 'مرحبا', en: 'hi' })
    expect(clean.hours[0].days_ar).toBe('كل يوم')
    expect(clean.zones[0]).toMatchObject({ maxKm: 3, fee: 5, time_en: 'soon' })
  })
})

describe('what the shop may use', () => {
  it('accepts usable delivery rules and hours, and nothing half-written', () => {
    expect(isUsableDelivery(settings())).toBe(true)
    expect(isUsableDelivery(settings({ zones: [] }))).toBe(false)
    expect(isUsableDelivery(settings({ freeFrom: null }))).toBe(false)
    expect(isUsableDelivery(settings({ zones: [zone(3), zone(2)] }))).toBe(
      false,
    )
    expect(isUsableDelivery(null)).toBe(false)
    expect(isUsableHours(settings().hours)).toBe(true)
    expect(isUsableHours([])).toBe(false)
    expect(isUsableHours('24 hours')).toBe(false)
  })
})

describe('the panel texts', () => {
  it('have a sentence for every error code, in Arabic and in English', () => {
    for (const code of SETTINGS_ERROR_CODES) {
      expect(adminAr.errors[code], `${code} in Arabic`).toBeTruthy()
      expect(adminEn.errors[code], `${code} in English`).toBeTruthy()
    }
  })
})

describe('the form draft', () => {
  it('keeps numbers as typed and gives the same settings back', () => {
    const original = settings()
    const draft = settingsToDraft(original)
    expect(draft.minimumOrder).toBe('20')
    expect(draft.zones[0].maxKm).toBe('3')
    expect(draftToSettings(draft)).toEqual(original)
  })

  it('turns an empty or broken number into null, which is then refused', () => {
    const draft = settingsToDraft(settings())
    draft.freeFrom = ''
    draft.zones[0].fee = 'abc'
    const back = draftToSettings(draft)
    expect(back.freeFrom).toBe(null)
    expect(back.zones[0].fee).toBe(null)
    expect(validateBranchSettings(back)).toBe('invalid_zones')
  })
})
