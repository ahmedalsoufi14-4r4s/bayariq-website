import { describe, expect, it } from 'vitest'
import {
  applyProductSettings,
  isWaitingForReview,
  productSettingsFromSettings,
} from './productSettings.js'

const milk = {
  id: 'milk',
  name: 'حليب',
  prices: { 'kilo-14': 17, 'al-mahamid': 16 },
}
const rice = { id: 'rice', name: 'رز', prices: { 'kilo-14': 40 } }
const oddPrice = {
  id: 'odd',
  name: 'منتج سعره غريب',
  prices: { 'kilo-14': 250 },
  review: { kind: 'price', reason: 'veryHigh', hideUntilAnswered: true },
}
// An optional carton question: the product stays on the site with its default.
const carton = {
  id: 'cola',
  name: 'كولا 24 * 330 مل',
  prices: { 'kilo-14': 2.5 },
  review: {
    kind: 'carton_count',
    important: false,
    onePieceName: 'كولا 330 مل',
  },
}
// An important carton question whose price is for the whole pack: it stays on the site with the
// count, pickup only because of that count.
const bigPack = {
  id: 'pack',
  name: 'عبوة 24 * 330 مل',
  prices: { 'kilo-14': 60 },
  pickupOnly: true,
  review: {
    kind: 'carton_count',
    important: true,
    onePieceName: 'عبوة 330 مل',
    pickupFromCount: true,
  },
}
// An important carton question whose price leans to one piece: shown as one piece while it waits.
const leaning = {
  id: 'lean',
  name: 'لبنة 200 جم',
  prices: { 'kilo-14': 6 },
  review: {
    kind: 'carton_count',
    important: true,
    onePieceName: 'لبنة 200 جم',
    shownAs: 'onePiece',
    wholePackName: 'لبنة 2 * 200 جم',
  },
}
// A real carton (by its unit or name): pickup only whatever the answer.
const waterCarton = {
  ...bigPack,
  id: 'water',
  review: { ...bigPack.review, pickupFromCount: undefined },
}
const none = { hidden: {}, reviews: {} }
const answer = (decision, name = null) => ({ decision, name })
const ids = (list) => list.map((product) => product.id)

describe('productSettingsFromSettings', () => {
  it('reads the hidden codes and the owner answers', () => {
    const settings = productSettingsFromSettings({
      hidden: { 'kilo-14': ['milk', 5] },
      reviews: {
        odd: { decision: 'approved', name: null },
        cola: { decision: 'fixed', name: 'كولا 330 مل' },
      },
    })
    expect(settings.hidden).toEqual({ 'kilo-14': ['milk'] })
    expect(settings.reviews.cola).toEqual({
      decision: 'fixed',
      name: 'كولا 330 مل',
    })
  })

  it('leaves out what is not usable, and gives nothing for no answer', () => {
    expect(productSettingsFromSettings(null)).toEqual(none)
    expect(productSettingsFromSettings({ hidden: [], reviews: 'x' })).toEqual({
      hidden: {},
      reviews: {},
    })
    expect(
      productSettingsFromSettings({
        hidden: { 'kilo-14': 'milk' },
        reviews: { odd: { decision: 'maybe' }, rice: { decision: 'hidden' } },
      }),
    ).toEqual({
      hidden: {},
      reviews: { rice: { decision: 'hidden', name: null } },
    })
  })
})

describe('isWaitingForReview', () => {
  it('is true for a flagged price until it is approved or fixed', () => {
    expect(isWaitingForReview(oddPrice, {})).toBe(true)
    expect(isWaitingForReview(oddPrice, { odd: answer('hidden') })).toBe(true)
    expect(isWaitingForReview(oddPrice, { odd: answer('approved') })).toBe(
      false,
    )
    expect(isWaitingForReview(oddPrice, { odd: answer('fixed', 'x') })).toBe(
      false,
    )
  })

  it('is never true for a carton question, important or not, or a plain product', () => {
    expect(isWaitingForReview(bigPack, {})).toBe(false)
    expect(isWaitingForReview(leaning, {})).toBe(false)
    expect(isWaitingForReview(carton, {})).toBe(false)
    expect(isWaitingForReview(milk, {})).toBe(false)
  })
})

describe('applyProductSettings', () => {
  it('hides a flagged price until an owner says it is right', () => {
    expect(ids(applyProductSettings([milk, oddPrice], none))).toEqual(['milk'])
    const approved = { ...none, reviews: { odd: answer('approved') } }
    expect(ids(applyProductSettings([milk, oddPrice], approved))).toEqual([
      'milk',
      'odd',
    ])
  })

  it('removes a product an owner hid, whatever it was', () => {
    const settings = { ...none, reviews: { milk: answer('hidden') } }
    expect(ids(applyProductSettings([milk, rice], settings))).toEqual(['rice'])
  })

  it('shows a fixed name, also to the search', () => {
    const settings = {
      ...none,
      reviews: { cola: answer('fixed', 'كولا 330 مل') },
    }
    const [fixed] = applyProductSettings(
      [{ ...carton, searchText: 'كولا 24 * 330 مل' }],
      settings,
    )
    expect(fixed.name).toBe('كولا 330 مل')
    expect(fixed.searchText).toBe('كولا 330 مل')
  })

  it('keeps an optional carton question as it is until it is answered', () => {
    expect(applyProductSettings([carton], none)).toEqual([carton])
  })

  it('keeps an important carton count on the site while it waits', () => {
    expect(applyProductSettings([bigPack, leaning], none)).toEqual([
      bigPack,
      leaning,
    ])
    const wholePack = { ...none, reviews: { pack: answer('approved') } }
    expect(applyProductSettings([bigPack], wholePack)).toEqual([bigPack])
  })

  it('"whole pack" puts the count back on one shown as one piece', () => {
    const wholePack = {
      ...none,
      reviews: { lean: answer('fixed', 'لبنة 2 * 200 جم') },
    }
    expect(applyProductSettings([leaning], wholePack)[0].name).toBe(
      'لبنة 2 * 200 جم',
    )
  })

  it('"one piece" lifts pickup only when only the kept count caused it', () => {
    const onePiece = {
      ...none,
      reviews: { pack: answer('fixed', 'عبوة 330 مل') },
    }
    const [shown] = applyProductSettings([bigPack], onePiece)
    expect(shown.name).toBe('عبوة 330 مل')
    expect(shown.pickupOnly).toBeUndefined()
    // The product in the list is not changed.
    expect(bigPack.pickupOnly).toBe(true)
  })

  it('"one piece" never lifts pickup only for a real carton', () => {
    const onePiece = {
      ...none,
      reviews: { water: answer('fixed', 'عبوة 330 مل') },
    }
    const [shown] = applyProductSettings([waterCarton], onePiece)
    expect(shown.pickupOnly).toBe(true)
  })

  it('"whole pack" keeps pickup only', () => {
    const wholePack = { ...none, reviews: { pack: answer('approved') } }
    expect(applyProductSettings([bigPack], wholePack)[0].pickupOnly).toBe(true)
    // A name fixed by hand is not "one piece" either.
    const renamed = {
      ...none,
      reviews: { pack: answer('fixed', 'عبوة كبيرة') },
    }
    expect(applyProductSettings([bigPack], renamed)[0].pickupOnly).toBe(true)
  })

  it('takes away the price of a branch that hides the product', () => {
    const settings = { hidden: { 'kilo-14': ['milk'] }, reviews: {} }
    const [shown] = applyProductSettings([milk], settings)
    expect(shown.prices).toEqual({ 'al-mahamid': 16 })
    // The other product and the original are not touched.
    expect(milk.prices).toEqual({ 'kilo-14': 17, 'al-mahamid': 16 })
    expect(applyProductSettings([rice], settings)).toEqual([rice])
  })

  it('removes a product every branch that sells it hides', () => {
    const settings = { hidden: { 'kilo-14': ['rice'] }, reviews: {} }
    expect(
      applyProductSettings([milk, rice], settings).map((p) => p.id),
    ).toEqual(['milk'])
  })

  it('ignores a branch that did not sell the product anyway', () => {
    const settings = { hidden: { 'al-harazat': ['rice'] }, reviews: {} }
    const list = [rice]
    expect(applyProductSettings(list, settings)).toBe(list)
  })

  it('gives back the same list when nothing changes, so pages do not redraw', () => {
    const list = [milk, rice, carton]
    expect(applyProductSettings(list, none)).toBe(list)
    expect(applyProductSettings(list)).toBe(list)
  })
})
