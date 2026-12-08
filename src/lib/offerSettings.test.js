import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import adminAr from '../i18n/admin.ar.json'
import adminEn from '../i18n/admin.en.json'
import {
  FEATURED_ERROR_CODES,
  OFFER_ERROR_CODES,
  OFFER_LIMITS,
  addDays,
  canEditOffer,
  offerLockReason,
  cleanOffer,
  emptyOffer,
  findUnsoldItems,
  getOfferStatus,
  getSaudiToday,
  isSoldBy,
  moveItem,
  sortOffersForPanel,
  validateFeatured,
  validateOffer,
} from './offerSettings.js'

const BRANCHES = ['al-mahamid', 'kilo-14', 'al-hamdaniyah', 'al-harazat']
const offer = (changes = {}) => ({
  id: null,
  titleAr: 'عرض الأسبوع',
  titleEn: 'Offer of the week',
  detailsAr: '',
  detailsEn: '',
  startsOn: '2026-12-05',
  endsOn: '2026-12-12',
  branchIds: null,
  active: true,
  image: null,
  items: ['1030757', '1032407'],
  ...changes,
})
const problem = (changes) => validateOffer(offer(changes), BRANCHES)

describe('validateOffer', () => {
  it('accepts a complete offer, for every branch or some, with or without products', () => {
    expect(problem({})).toBe(null)
    expect(problem({ branchIds: ['kilo-14'] })).toBe(null)
    expect(problem({ items: [] })).toBe(null)
    expect(problem({ titleEn: '' })).toBe(null)
    expect(problem({ id: '11111111-1111-4111-8111-111111111111' })).toBe(null)
    expect(validateOffer(emptyOffer('2026-12-05', null), BRANCHES)).toBe(
      'invalid_title',
    )
  })

  it('refuses what is not an offer, and a bad id', () => {
    for (const bad of [null, 'x', 5, []]) {
      expect(validateOffer(bad, BRANCHES)).toBe('invalid_offer')
    }
    expect(problem({ id: 'abc' })).toBe('invalid_offer')
    expect(problem({ id: 12 })).toBe('invalid_offer')
  })

  it('needs an Arabic title of 1 to 120 characters, and keeps the English one short', () => {
    expect(problem({ titleAr: '   ' })).toBe('invalid_title')
    expect(problem({ titleAr: 'ع'.repeat(OFFER_LIMITS.title + 1) })).toBe(
      'invalid_title',
    )
    expect(problem({ titleAr: 'ع'.repeat(OFFER_LIMITS.title) })).toBe(null)
    expect(problem({ titleEn: undefined })).toBe('invalid_title')
    expect(problem({ titleEn: 'x'.repeat(121) })).toBe('invalid_title')
  })

  it('keeps the details to 500 characters in each language', () => {
    expect(problem({ detailsAr: 'x'.repeat(501) })).toBe('invalid_details')
    expect(problem({ detailsEn: 7 })).toBe('invalid_details')
    expect(problem({ detailsEn: 'x'.repeat(500) })).toBe(null)
  })

  it('needs two real dates, the last not before the first (one day is fine)', () => {
    expect(problem({ startsOn: '2026-02-30' })).toBe('invalid_dates')
    expect(problem({ startsOn: '5/12/2026' })).toBe('invalid_dates')
    expect(problem({ endsOn: undefined })).toBe('invalid_dates')
    expect(problem({ startsOn: '2026-12-10', endsOn: '2026-12-09' })).toBe(
      'invalid_dates',
    )
    expect(problem({ startsOn: '2026-12-10', endsOn: '2026-12-10' })).toBe(null)
    expect(problem({ startsOn: '2028-02-29', endsOn: '2028-03-01' })).toBe(null)
  })

  it('needs active to be true or false', () => {
    expect(problem({ active: 'yes' })).toBe('invalid_active')
    expect(problem({ active: undefined })).toBe('invalid_active')
    expect(problem({ active: false })).toBe(null)
  })

  it('takes null for every branch, or a list of real branches, none twice', () => {
    expect(problem({ branchIds: undefined })).toBe(null)
    expect(problem({ branchIds: [] })).toBe('invalid_branches')
    expect(problem({ branchIds: 'kilo-14' })).toBe('invalid_branches')
    expect(problem({ branchIds: ['nowhere'] })).toBe('invalid_branches')
    expect(problem({ branchIds: ['kilo-14', 'kilo-14'] })).toBe(
      'invalid_branches',
    )
  })

  it('takes up to 40 products, each once', () => {
    expect(problem({ items: 'milk' })).toBe('invalid_items')
    expect(problem({ items: ['a', 'a'] })).toBe('invalid_items')
    expect(problem({ items: [12] })).toBe('invalid_items')
    expect(problem({ items: [''] })).toBe('invalid_items')
    const many = (count) => Array.from({ length: count }, (_, n) => `p${n}`)
    expect(problem({ items: many(OFFER_LIMITS.items) })).toBe(null)
    expect(problem({ items: many(OFFER_LIMITS.items + 1) })).toBe(
      'invalid_items',
    )
  })

  it('takes no picture, or the path of one in the bucket', () => {
    const id = '6f0c2d3a-1b4e-4c5d-8e9f-0a1b2c3d4e5f'
    expect(problem({ image: undefined })).toBe(null)
    expect(problem({ image: null })).toBe(null)
    expect(problem({ image: `kilo-14/${id}.webp` })).toBe(null)
    expect(problem({ image: `all/${id}.jpg` })).toBe(null)
    expect(problem({ image: 'https://example.com/a.webp' })).toBe(
      'invalid_image',
    )
    expect(problem({ image: `kilo-14/${id}.png` })).toBe('invalid_image')
    expect(problem({ image: 5 })).toBe('invalid_image')
  })

  it('reports the first problem in the order of the SQL function', () => {
    expect(problem({ titleAr: '', startsOn: 'x', items: 'x' })).toBe(
      'invalid_title',
    )
    expect(problem({ startsOn: 'x', items: 'x' })).toBe('invalid_dates')
    expect(problem({ items: 'x', image: 'x' })).toBe('invalid_items')
  })
})

describe('validateFeatured', () => {
  it('takes 0 to 24 codes, none twice', () => {
    expect(validateFeatured([])).toBe(null)
    expect(validateFeatured(['a', 'b'])).toBe(null)
    expect(validateFeatured(['a', 'a'])).toBe('invalid_featured')
    expect(validateFeatured('a')).toBe('invalid_featured')
    expect(validateFeatured([5])).toBe('invalid_featured')
    const many = (count) => Array.from({ length: count }, (_, n) => `p${n}`)
    expect(validateFeatured(many(OFFER_LIMITS.featured))).toBe(null)
    expect(validateFeatured(many(OFFER_LIMITS.featured + 1))).toBe(
      'invalid_featured',
    )
  })
})

describe('the error codes', () => {
  it('are exactly the ones the SQL functions can raise', () => {
    // The offer functions were made in one migration and changed in a later one (the picture).
    const sql = [
      '20261205160000_offers_featured.sql',
      '20261205170000_offer_images.sql',
      '20261206140000_offer_creators.sql',
    ]
      .map((file) =>
        readFileSync(
          new URL(`../../supabase/migrations/${file}`, import.meta.url),
          'utf8',
        ),
      )
      .join('\n')
    const raised = [
      ...sql.matchAll(/(?:raise exception|return) '([a-z_]+)'/g),
    ].map((match) => match[1])
    expect([...new Set(raised)].sort()).toEqual(
      [...new Set([...OFFER_ERROR_CODES, ...FEATURED_ERROR_CODES])].sort(),
    )
  })

  it('each have a sentence in the panel texts, in Arabic and in English', () => {
    for (const code of [...OFFER_ERROR_CODES, ...FEATURED_ERROR_CODES]) {
      expect(adminAr.errors[code], `${code} in Arabic`).toBeTruthy()
      expect(adminEn.errors[code], `${code} in English`).toBeTruthy()
    }
  })

  it('the panel texts of both languages have the same keys', () => {
    const keys = (value, prefix = '') =>
      Object.entries(value).flatMap(([key, inner]) =>
        typeof inner === 'object'
          ? keys(inner, `${prefix}${key}.`)
          : [`${prefix}${key}`],
      )
    for (const part of ['offers', 'picker', 'featured']) {
      expect(keys(adminAr[part]).sort()).toEqual(keys(adminEn[part]).sort())
    }
  })
})

describe('cleanOffer', () => {
  it('trims the texts and gives null for every branch', () => {
    const clean = cleanOffer(
      offer({ titleAr: '  عرض ', detailsEn: ' hi ', branchIds: undefined }),
    )
    expect(clean.titleAr).toBe('عرض')
    expect(clean.detailsEn).toBe('hi')
    expect(clean.branchIds).toBe(null)
    expect(clean.id).toBe(null)
    expect(clean.image).toBe(null)
  })
})

describe('days', () => {
  it('adds days to a date, across months and years', () => {
    expect(addDays('2026-12-05', 7)).toBe('2026-12-12')
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04')
    expect(addDays('2028-02-27', 2)).toBe('2028-02-29')
  })

  it('a new offer runs from today for a week', () => {
    const fresh = emptyOffer('2026-12-05', ['kilo-14'])
    expect(fresh).toMatchObject({
      id: null,
      startsOn: '2026-12-05',
      endsOn: '2026-12-12',
      branchIds: ['kilo-14'],
      active: true,
      image: null,
      items: [],
    })
  })

  it('today is the date in Saudi Arabia, whatever the computer’s time zone', () => {
    // 22:30 UTC on 5 December is already 6 December, 01:30, in Riyadh (UTC+3).
    expect(getSaudiToday(new Date('2026-12-05T22:30:00Z'))).toBe('2026-12-06')
    expect(getSaudiToday(new Date('2026-12-05T20:59:00Z'))).toBe('2026-12-05')
  })
})

describe('getOfferStatus', () => {
  const today = '2026-12-10'
  it('is running from the first day to the end of the last', () => {
    expect(
      getOfferStatus(offer({ startsOn: today, endsOn: today }), today),
    ).toBe('running')
    expect(getOfferStatus(offer(), '2026-12-12')).toBe('running')
  })

  it('is scheduled before, ended after, and paused when switched off', () => {
    expect(getOfferStatus(offer(), '2026-12-04')).toBe('scheduled')
    expect(getOfferStatus(offer(), '2026-12-13')).toBe('ended')
    expect(getOfferStatus(offer({ active: false }), '2026-12-13')).toBe(
      'paused',
    )
  })
})

describe('sortOffersForPanel', () => {
  it('lists running first, then scheduled, paused and ended, each by its last day', () => {
    const today = '2026-12-10'
    const list = [
      offer({ id: 'ended-old', startsOn: '2026-11-01', endsOn: '2026-11-05' }),
      offer({
        id: 'running-late',
        startsOn: '2026-12-01',
        endsOn: '2026-12-31',
      }),
      offer({ id: 'paused', active: false }),
      offer({ id: 'scheduled', startsOn: '2026-12-20', endsOn: '2026-12-25' }),
      offer({
        id: 'running-soon',
        startsOn: '2026-12-01',
        endsOn: '2026-12-11',
      }),
      offer({ id: 'ended-new', startsOn: '2026-11-20', endsOn: '2026-12-01' }),
    ]
    expect(sortOffersForPanel(list, today).map((item) => item.id)).toEqual([
      'running-soon',
      'running-late',
      'scheduled',
      'paused',
      'ended-new',
      'ended-old',
    ])
    expect(list[0].id).toBe('ended-old')
  })
})

describe('canEditOffer and offerLockReason', () => {
  const owner = { role: 'owner', branchId: null }
  const manager = { role: 'manager', branchId: 'kilo-14' }
  const byManager = (changes) => offer({ createdByRole: 'manager', ...changes })
  it('lets an owner change any offer, a manager’s too', () => {
    expect(canEditOffer(owner, offer())).toBe(true)
    expect(canEditOffer(owner, byManager({ branchIds: ['kilo-14'] }))).toBe(
      true,
    )
  })

  it('lets a manager change only an offer a manager made for their branch alone', () => {
    expect(canEditOffer(manager, byManager({ branchIds: ['kilo-14'] }))).toBe(
      true,
    )
    for (const branchIds of [['al-mahamid'], null, ['kilo-14', 'al-mahamid']]) {
      expect(offerLockReason(manager, byManager({ branchIds }))).toBe('branch')
    }
  })

  it('never lets a manager change an owner’s offer, even for their branch alone', () => {
    for (const createdByRole of ['owner', undefined]) {
      expect(
        offerLockReason(
          manager,
          offer({ branchIds: ['kilo-14'], createdByRole }),
        ),
      ).toBe('owner')
    }
    expect(offerLockReason(owner, offer({ createdByRole: 'owner' }))).toBe(null)
  })
})

describe('isSoldBy', () => {
  const product = { prices: { 'kilo-14': 5 } }
  it('asks the offer’s branches, or every branch for null', () => {
    expect(isSoldBy(product, ['kilo-14'], BRANCHES)).toBe(true)
    expect(isSoldBy(product, ['al-mahamid'], BRANCHES)).toBe(false)
    expect(isSoldBy(product, ['al-mahamid', 'kilo-14'], BRANCHES)).toBe(true)
    expect(isSoldBy(product, null, BRANCHES)).toBe(true)
    expect(isSoldBy({ prices: {} }, null, BRANCHES)).toBe(false)
  })
})

describe('moveItem', () => {
  it('moves one place up or down and leaves the list alone', () => {
    const list = ['a', 'b', 'c']
    expect(moveItem(list, 1, -1)).toEqual(['b', 'a', 'c'])
    expect(moveItem(list, 1, 1)).toEqual(['a', 'c', 'b'])
    expect(list).toEqual(['a', 'b', 'c'])
  })

  it('does nothing at the ends', () => {
    const list = ['a', 'b']
    expect(moveItem(list, 0, -1)).toBe(list)
    expect(moveItem(list, 1, 1)).toBe(list)
  })
})

describe('findUnsoldItems', () => {
  const byCode = new Map([
    ['a', { id: 'a', prices: { 'kilo-14': 5 } }],
    ['b', { id: 'b', prices: { 'al-mahamid': 6 } }],
  ])

  it('lists the products none of the branches sells, and codes that left the data', () => {
    expect(
      findUnsoldItems(['a', 'b', 'gone'], byCode, ['kilo-14'], BRANCHES),
    ).toEqual(['b', 'gone'])
  })

  it('counts every branch when the offer is for all of them', () => {
    expect(findUnsoldItems(['a', 'b'], byCode, null, BRANCHES)).toEqual([])
  })
})
