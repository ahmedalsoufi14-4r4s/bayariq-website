import { describe, expect, it } from 'vitest'
import {
  formatDate,
  formatDayName,
  getActiveOffers,
  getOfferProducts,
  getOffersForBranch,
  offersFromSettings,
} from './offers.js'

const offers = [
  { id: 'december', validUntil: '2026-12-31' },
  { id: 'november', validUntil: '2026-11-30' },
  { id: 'october', validUntil: '2026-10-31' },
]
const ids = (list) => list.map((offer) => offer.id)

// Offer days are Saudi days (UTC+3, no daylight saving), whatever the visitor's time zone, so
// every time here is written in UTC and means a known time in Riyadh.
describe('getActiveOffers', () => {
  it('hides expired offers and shows the soonest ending first', () => {
    const now = new Date('2026-11-04T09:00:00Z')
    expect(ids(getActiveOffers(offers, now))).toEqual(['november', 'december'])
  })

  it('keeps an offer until the end of its last day in Saudi Arabia', () => {
    // 23:59 on 30 November in Riyadh is 20:59 UTC; one minute later it is 1 December there.
    const lastMinute = new Date('2026-11-30T20:59:00Z')
    const nextMorning = new Date('2026-11-30T21:00:00Z')
    expect(ids(getActiveOffers(offers, lastMinute))).toEqual([
      'november',
      'december',
    ])
    expect(ids(getActiveOffers(offers, nextMorning))).toEqual(['december'])
  })

  it('follows the Saudi day for a visitor on another side of the world', () => {
    // 10:00 in Los Angeles on 30 November is 21:00 UTC: already 1 December in Riyadh.
    const visitorStillOn30th = new Date('2026-11-30T18:00:00Z')
    const riyadhAlreadyOn1st = new Date('2026-11-30T21:00:00Z')
    expect(ids(getActiveOffers(offers, visitorStillOn30th))).toContain(
      'november',
    )
    expect(ids(getActiveOffers(offers, riyadhAlreadyOn1st))).not.toContain(
      'november',
    )
  })

  it('does not reorder the original list', () => {
    getActiveOffers(offers, new Date('2026-01-01T09:00:00Z'))
    expect(ids(offers)).toEqual(['december', 'november', 'october'])
  })
})

describe('formatDate', () => {
  it('formats a date in English', () => {
    expect(formatDate('2026-11-30', 'en-GB')).toBe('30 November 2026')
  })

  it('formats a date in Arabic with the Gregorian calendar and Western digits', () => {
    const text = formatDate('2026-11-30', 'ar-SA-u-ca-gregory-nu-latn')
    expect(text).toContain('30')
    expect(text).toContain('نوفمبر')
    expect(text).toContain('2026')
  })
})

describe('getActiveOffers with a first day', () => {
  it('hides an offer from the database until its first day', () => {
    const scheduled = {
      id: 'later',
      startsOn: '2026-12-20',
      validUntil: '2026-12-31',
    }
    const running = {
      id: 'now',
      startsOn: '2026-12-01',
      validUntil: '2026-12-25',
    }
    expect(
      ids(
        getActiveOffers([scheduled, running], new Date('2026-12-10T09:00:00Z')),
      ),
    ).toEqual(['now'])
    expect(
      ids(
        getActiveOffers([scheduled, running], new Date('2026-12-20T09:00:00Z')),
      ),
    ).toEqual(['now', 'later'])
  })
})

describe('getOffersForBranch', () => {
  const list = [
    { id: 'all', branchIds: null },
    { id: 'kilo', branchIds: ['kilo-14'] },
    { id: 'two', branchIds: ['kilo-14', 'al-mahamid'] },
    { id: 'static' },
  ]
  it('keeps the offers for every branch and the ones that list the chosen branch', () => {
    expect(ids(getOffersForBranch(list, 'kilo-14'))).toEqual([
      'all',
      'kilo',
      'two',
      'static',
    ])
    expect(ids(getOffersForBranch(list, 'al-harazat'))).toEqual([
      'all',
      'static',
    ])
  })

  it('keeps all of them before a branch is chosen', () => {
    expect(getOffersForBranch(list, null)).toHaveLength(4)
  })
})

describe('offersFromSettings', () => {
  const staticOffers = [{ id: 'static', validUntil: '2026-12-31' }]
  const row = (changes = {}) => ({
    id: 'a1',
    title_ar: 'عرض',
    title_en: 'Offer',
    details_ar: '',
    details_en: '',
    image: null,
    startsOn: '2026-12-01',
    validUntil: '2026-12-31',
    branchIds: null,
    items: [{ id: 'milk', category: 'dairy' }],
    ...changes,
  })

  it('uses the static offers when the database did not answer', () => {
    expect(offersFromSettings(staticOffers, null)).toBe(staticOffers)
    expect(offersFromSettings(staticOffers, {})).toBe(staticOffers)
    expect(offersFromSettings(staticOffers, { offers: 'x' })).toBe(staticOffers)
  })

  it('uses the database’s offers when it answered, even none', () => {
    expect(offersFromSettings(staticOffers, { offers: [] })).toEqual([])
    expect(
      offersFromSettings(staticOffers, { offers: [row()] }).map((o) => o.id),
    ).toEqual(['a1'])
  })

  it('leaves out an offer that is not usable and a product with no category', () => {
    const offers = offersFromSettings(staticOffers, {
      offers: [
        row(),
        row({ id: 5 }),
        row({ title_ar: ' ' }),
        row({ validUntil: undefined }),
        row({
          id: 'b2',
          items: [
            { id: 'milk', category: 'dairy' },
            { id: 'gone', category: null },
            { category: 'dairy' },
          ],
        }),
      ],
    })
    expect(offers.map((offer) => offer.id)).toEqual(['a1', 'b2'])
    expect(offers[1].items).toEqual([{ id: 'milk', category: 'dairy' }])
  })
})

describe('getOfferProducts', () => {
  const milk = { id: 'milk', prices: { 'kilo-14': 5, 'al-mahamid': 6 } }
  const rice = { id: 'rice', prices: { 'al-mahamid': 20 } }
  const items = [
    { id: 'rice', category: 'rice' },
    { id: 'milk', category: 'dairy' },
    { id: 'gone', category: 'dairy' },
  ]
  const byCategory = { dairy: [milk], rice: [rice] }

  it('gives the products in the offer’s order at the chosen branch’s prices', () => {
    const { products, unavailable, missing } = getOfferProducts(
      items,
      byCategory,
      'al-mahamid',
    )
    expect(products.map((p) => [p.id, p.price])).toEqual([
      ['rice', 20],
      ['milk', 6],
    ])
    expect(unavailable).toBe(0)
    expect(missing).toBe(0)
  })

  it('counts the products the chosen branch does not sell', () => {
    const { products, unavailable } = getOfferProducts(
      items,
      byCategory,
      'kilo-14',
    )
    expect(products.map((p) => p.id)).toEqual(['milk'])
    expect(unavailable).toBe(1)
  })

  it('shows the lowest prices before a branch is chosen', () => {
    const { products } = getOfferProducts(items, byCategory, null)
    expect(products.map((p) => [p.id, p.price])).toEqual([
      ['rice', 20],
      ['milk', 5],
    ])
  })

  it('counts the products whose category has not loaded yet', () => {
    const { products, missing } = getOfferProducts(
      items,
      { dairy: [milk] },
      'al-mahamid',
    )
    expect(products.map((p) => p.id)).toEqual(['milk'])
    expect(missing).toBe(1)
  })
})

describe('offersFromSettings: the picture and the English texts', () => {
  const row = (changes = {}) => ({
    id: 'a',
    title_ar: 'عرض',
    title_en: '',
    details_ar: 'تفاصيل',
    details_en: '  ',
    image: 'kilo-14/x.webp',
    validUntil: '2026-12-12',
    items: [],
    ...changes,
  })

  it('shows the Arabic texts when the English ones were left empty', () => {
    const [offer] = offersFromSettings([], { offers: [row()] })
    expect(offer.title_en).toBe('عرض')
    expect(offer.details_en).toBe('تفاصيل')
  })

  it('keeps the English texts that were written', () => {
    const [offer] = offersFromSettings([], {
      offers: [row({ title_en: 'Deal', details_en: 'Details' })],
    })
    expect(offer.title_en).toBe('Deal')
    expect(offer.details_en).toBe('Details')
  })

  it('turns the picture path into an address with the one the backend gives', () => {
    const [offer] = offersFromSettings(
      [],
      { offers: [row()] },
      (path) => `https://files.example/${path}`,
    )
    expect(offer.image).toBe('https://files.example/kilo-14/x.webp')
  })

  it('has no picture when the offer has none', () => {
    const [offer] = offersFromSettings(
      [],
      { offers: [row({ image: null })] },
      () => 'never',
    )
    expect(offer.image).toBe(null)
  })
})

describe('formatDayName', () => {
  it('says the weekday, the day and the month', () => {
    expect(formatDayName('2026-12-06', 'en-GB')).toBe('Sunday 6 December')
    expect(formatDayName('2026-12-06', 'ar-SA-u-ca-gregory-nu-latn')).toBe(
      'الأحد 6 ديسمبر',
    )
  })
})
