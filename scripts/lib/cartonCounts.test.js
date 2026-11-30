import { describe, expect, it } from 'vitest'
import {
  checkCountRule,
  countFeatures,
  countLabel,
  decideCount,
  learnCountRule,
  readCount,
  readSize,
  stripCount,
  usualPrices,
} from './cartonCounts.js'

const product = (posName, price, category = 'beverages') => ({
  name: posName,
  posName,
  category,
  prices: { 'kilo-14': price },
})

describe('readCount', () => {
  it('reads the leading count, the size of one piece and what follows it', () => {
    expect(readCount('مياه نوفا 24 * 330 مل')).toMatchObject({
      count: 24,
      factors: 2,
      size: 330,
      kind: 'ml',
      unitWord: 'مل',
      wordsAfter: 0,
      text: '24 * 330',
    })
    expect(readCount('عصير راني 12*1 لتر بلاستيك')).toMatchObject({
      count: 12,
      size: 1000,
      kind: 'ml',
      wordsAfter: 1,
    })
    expect(readCount('شاي ربيع 12 * 100 خيط')).toMatchObject({
      kind: 'piece',
      size: 100,
    })
    expect(readCount('بسكويت 12 * 24 * 28 جم').factors).toBe(3)
  })

  it('reads names with tatweel, and gives null without a count', () => {
    expect(readCount('حليب 24 * 200 مـــل').unitWord).toBe('مل')
    expect(readCount('سكر الاسرة 5 كجم')).toBe(null)
  })
})

describe('stripCount', () => {
  it('removes only the leading count', () => {
    expect(stripCount('مياه نوفا 24 * 330 مل')).toBe('مياه نوفا 330 مل')
    expect(stripCount('مناديل فاين 6 * 4 * 130 منديل')).toBe(
      'مناديل فاين 4 * 130 منديل',
    )
    expect(stripCount('سكر 5 كجم')).toBe('سكر 5 كجم')
  })
})

describe('countLabel', () => {
  it('tells whether the 22 Nov name dropped the count, kept it, or is something else', () => {
    const posName = 'مياه نوفا 24 * 330 مل'
    expect(countLabel(posName, 'مياه نوفا 330 مل')).toBe('strip')
    expect(countLabel(posName, 'مياه نوفا 24*330 مل')).toBe('keep')
    expect(countLabel(posName, 'مياه نوفا صغير')).toBe(null)
    expect(countLabel(posName, undefined)).toBe(null)
    expect(countLabel('سكر 5 كجم', 'سكر 5 كجم')).toBe(null)
  })
})

describe('the price under both readings', () => {
  it('reads the size of names without a count', () => {
    expect(readSize('سكر 5 كجم')).toEqual({ kind: 'g', size: 5000 })
    expect(readSize('مياه 24 * 330 مل')).toBe(null)
  })

  it('says which reading gives a usual price for the category', () => {
    // Water in this category costs 0.5 SAR for 330 ml.
    const plain = ['صحة', 'نوفا', 'تانيا', 'بيرين', 'هنا'].map((brand) =>
      product(`مياه ${brand} 330 مل`, 0.5),
    )
    const usual = usualPrices(plain)
    expect(usual.get('beverages ml')).toBeCloseTo(0.5 / 330)
    expect(countFeatures(product('مياه 24 * 330 مل', 0.5), usual).price).toBe(
      'one',
    )
    expect(countFeatures(product('مياه 24 * 330 مل', 12), usual).price).toBe(
      'whole',
    )
    expect(
      countFeatures(product('مياه 24 * 330 مل', 12, 'toys'), usual).price,
    ).toBe('unknown')
  })
})

describe('the classifier', () => {
  const usual = new Map()
  const example = (id, posName, label) => ({
    id,
    label,
    features: countFeatures(product(posName, 1), usual),
  })
  // Water of 24 is always stripped; packs of 4 are always kept; 12 * ... حبة is mixed.
  const examples = [
    ...['10', '11', '12', '13', '14', '15'].map((id) =>
      example(id, 'مياه صحة 24 * 330 مل', 'strip'),
    ),
    ...['20', '21', '22', '23', '24', '25'].map((id) =>
      example(id, 'بسكويت ماري 4 * 93 جم', 'keep'),
    ),
    ...['30', '31', '32', '33', '34', '35'].map((id, index) =>
      example(id, 'قفاز طبي 12 * 70 حبة', index % 2 ? 'strip' : 'keep'),
    ),
  ]
  const guess = learnCountRule(examples)
  const decide = (posName) =>
    decideCount(guess(countFeatures(product(posName, 1), usual)))

  it('follows what the most alike 22 Nov names did', () => {
    expect(decide('مياه صحة 24 * 330 مل')).toBe('strip')
    expect(decide('بسكويت جديد 4 * 93 جم')).toBe('keep')
  })

  it('is not sure when the alike names disagree or when there are too few', () => {
    expect(decide('قفاز جديد 12 * 70 حبة')).toBe(null)
    expect(decideCount({ strip: 0, keep: 0 })).toBe(null)
    expect(decideCount({ strip: 17, keep: 3 })).toBe('strip')
    expect(decideCount({ strip: 16, keep: 4 })).toBe(null)
  })

  it('groups the counts with few examples', () => {
    // 4 has six examples, 3 none: "3 * 93 جم" falls back to the 2-factor names, which disagree.
    expect(decide('بسكويت 3 * 93 جم')).toBe(null)
  })

  it('is checked on examples it has not learned from', () => {
    const check = checkCountRule(examples, (id) => id.endsWith('5'))
    expect(check.heldOut).toBe(3)
    // The held-out water and biscuits are decided and agree; the gloves are not decided.
    expect(check).toMatchObject({ decided: 2, agreed: 2, agreement: 1 })
  })
})
