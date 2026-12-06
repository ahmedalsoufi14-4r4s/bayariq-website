import { describe, expect, it } from 'vitest'
import {
  ANSWERS,
  buildAnswer,
  countWaiting,
  hiddenEntries,
  isOnSite,
  isShownIn,
  reviewQueue,
  withHidden,
  withReview,
} from './productReview.js'

const price = (id, name, reason = 'veryHigh') => ({
  id,
  name,
  prices: { 'kilo-14': 250 },
  review: { kind: 'price', reason, hideUntilAnswered: true },
})
const carton = (id, name, important) => ({
  id,
  name,
  prices: { 'kilo-14': 2.5 },
  review: {
    kind: 'carton_count',
    important,
    onePieceName: `${name} حبة`,
  },
})
const plain = { id: 'milk', name: 'حليب', prices: { 'kilo-14': 17 } }

describe('reviewQueue', () => {
  const products = [
    plain,
    carton('c1', 'ب كولا', false),
    carton('c2', 'ا عصير', true),
    price('p1', 'ج زيت'),
    price('p2', 'أ جبنة', 'sameName'),
  ]

  it('asks the important ones first (prices, then cartons), then the ones that can wait', () => {
    const queue = reviewQueue(products, {})
    expect(queue.map((entry) => entry.product.id)).toEqual([
      'p2',
      'p1',
      'c2',
      'c1',
    ])
    expect(queue.map((entry) => entry.group)).toEqual([
      'important',
      'important',
      'important',
      'optional',
    ])
    expect(queue.map((entry) => entry.question)).toEqual([
      'price',
      'price',
      'cartonCount',
      'cartonCount',
    ])
  })

  it('drops what has an answer, whatever the answer was', () => {
    const reviews = { p1: { decision: 'hidden' }, c2: { decision: 'approved' } }
    expect(
      reviewQueue(products, reviews).map((entry) => entry.product.id),
    ).toEqual(['p2', 'c1'])
    expect(countWaiting(products, reviews)).toBe(2)
    expect(countWaiting(products, {})).toBe(4)
  })
})

describe('buildAnswer', () => {
  it('says a price is right, or hides it', () => {
    expect(buildAnswer(price('p1', 'x'), 'correct')).toEqual({
      code: 'p1',
      kind: 'price',
      decision: 'approved',
    })
    expect(buildAnswer(price('p1', 'x'), 'hide').decision).toBe('hidden')
  })

  it('fixes a name, which must be 1 to 200 characters', () => {
    const product = price('p1', 'x')
    expect(buildAnswer(product, 'rename', '  اسم جديد ')).toEqual({
      code: 'p1',
      kind: 'price',
      decision: 'fixed',
      name: 'اسم جديد',
    })
    expect(buildAnswer(product, 'rename', '   ')).toBeNull()
    expect(buildAnswer(product, 'rename', 'ا'.repeat(201))).toBeNull()
  })

  it('answers a carton count: one piece gives the shorter name, the whole pack keeps it', () => {
    const product = carton('c1', 'كولا 24 * 330 مل', true)
    expect(buildAnswer(product, 'onePiece')).toEqual({
      code: 'c1',
      kind: 'carton_count',
      decision: 'fixed',
      name: 'كولا 24 * 330 مل حبة',
      carton: 'onePiece',
    })
    expect(buildAnswer(product, 'wholePack')).toEqual({
      code: 'c1',
      kind: 'carton_count',
      decision: 'approved',
      carton: 'wholePack',
    })
    expect(buildAnswer(product, 'hide').decision).toBe('hidden')
  })

  it('puts the count back with "whole pack" on one shown as one piece while it waits', () => {
    const product = carton('c2', 'لبنة 200 جم', true)
    product.review = {
      ...product.review,
      onePieceName: 'لبنة 200 جم',
      shownAs: 'onePiece',
      wholePackName: 'لبنة 2 * 200 جم',
    }
    expect(buildAnswer(product, 'wholePack')).toEqual({
      code: 'c2',
      kind: 'carton_count',
      decision: 'fixed',
      name: 'لبنة 2 * 200 جم',
      carton: 'wholePack',
    })
    expect(buildAnswer(product, 'onePiece').name).toBe('لبنة 200 جم')
  })

  it('refuses an answer that does not fit the question', () => {
    expect(buildAnswer(price('p1', 'x'), 'onePiece')).toBeNull()
    expect(buildAnswer(carton('c1', 'x', true), 'correct')).toBeNull()
    expect(buildAnswer(carton('c1', 'x', true), 'rename', 'y')).toBeNull()
  })

  it('offers each question only its answers', () => {
    expect(ANSWERS.price).toEqual(['correct', 'hide', 'rename'])
    expect(ANSWERS.cartonCount).toEqual(['onePiece', 'wholePack', 'hide'])
  })
})

describe('the hidden list', () => {
  const hidden = { 'kilo-14': ['b', 'a'], 'al-mahamid': ['c'] }

  it('lists the given branches in their order, then by code', () => {
    expect(hiddenEntries(hidden, ['al-mahamid', 'kilo-14'])).toEqual([
      { code: 'c', branchId: 'al-mahamid' },
      { code: 'a', branchId: 'kilo-14' },
      { code: 'b', branchId: 'kilo-14' },
    ])
    expect(hiddenEntries(hidden, ['kilo-14']).map((e) => e.code)).toEqual([
      'a',
      'b',
    ])
    expect(hiddenEntries({}, ['kilo-14'])).toEqual([])
  })

  it('knows what is shown, and changes a copy without touching the original', () => {
    expect(isShownIn(hidden, 'kilo-14', 'a')).toBe(false)
    expect(isShownIn(hidden, 'kilo-14', 'z')).toBe(true)
    const next = withHidden(hidden, 'kilo-14', 'z', true)
    expect(next['kilo-14']).toEqual(['b', 'a', 'z'])
    expect(withHidden(next, 'kilo-14', 'a', false)['kilo-14']).toEqual([
      'b',
      'z',
    ])
    expect(hidden['kilo-14']).toEqual(['b', 'a'])
    // Hiding twice does not repeat the code.
    expect(withHidden(next, 'kilo-14', 'z', true)['kilo-14']).toEqual([
      'b',
      'a',
      'z',
    ])
  })

  it('adds and takes back an answer', () => {
    const reviews = withReview({}, 'p1', { decision: 'approved' })
    expect(reviews).toEqual({ p1: { decision: 'approved' } })
    expect(withReview(reviews, 'p1', null)).toEqual({})
    expect(reviews.p1).toBeDefined()
  })
})

describe('isOnSite', () => {
  it('is false for what waits for an answer and for a product an owner hid', () => {
    expect(isOnSite(price('p1', 'x'), {})).toBe(false)
    expect(isOnSite(price('p1', 'x'), { p1: { decision: 'approved' } })).toBe(
      true,
    )
    expect(isOnSite(plain, { milk: { decision: 'hidden' } })).toBe(false)
    // A carton question stays on the site while it waits, important or not.
    expect(isOnSite(carton('c1', 'x', true), {})).toBe(true)
    expect(isOnSite(carton('c2', 'x', false), {})).toBe(true)
    expect(isOnSite(plain, {})).toBe(true)
  })
})
