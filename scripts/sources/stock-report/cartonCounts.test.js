import { describe, expect, it } from 'vitest'
import {
  decideCount,
  priceSays,
  readCount,
  readSize,
  stripCount,
  usualPrice,
  usualPrices,
} from './cartonCounts.js'

const product = (posName, price, category = 'beverages') => ({
  name: posName,
  posName,
  category,
  prices: { 'kilo-14': price },
})

// The usual prices of a small shop: water, cans, cheese, labneh and juice without counts.
const usual = usualPrices([
  ...['صحة', 'نوفا', 'تانيا', 'بيرين', 'هنا'].map((brand) =>
    product(`مياه ${brand} 600 مل`, 1),
  ),
  ...['كوكا', 'ميرندا', 'سفن', 'شاني', 'ديو'].map((brand) =>
    product(`مشروب ${brand} 320 مل`, 2.5),
  ),
  ...['المراعي', 'نادك', 'الصافي', 'السعودية', 'بوك'].map((brand) =>
    product(`جبنة ${brand} 240 جم`, 9, 'dairy'),
  ),
  ...['المراعي', 'نادك', 'الصافي', 'السعودية', 'بوك'].map((brand) =>
    product(`لبنة ${brand} 180 جم`, 4.5, 'dairy'),
  ),
])

// The name the site shows, by decideCount and stripCount.
function shownName(posName, price, category) {
  const { decision } = decideCount(product(posName, price, category), usual)
  return decision === 'strip' ? stripCount(posName) : posName
}

describe('readCount', () => {
  it('reads the count, the size of one piece and its unit', () => {
    expect(readCount('مياه نوفا 24 * 330 مل')).toMatchObject({
      count: 24,
      factors: 2,
      size: 330,
      kind: 'ml',
      text: '24 * 330',
    })
    expect(readCount('عصير راني 12*1 لتر بلاستيك')).toMatchObject({
      count: 12,
      size: 1000,
      kind: 'ml',
    })
    // One tea box holds 100 bags of 1.5 g.
    expect(readCount('شاي ليبتون 12 * 100 * 1.5 جم')).toMatchObject({
      factors: 3,
      size: 150,
    })
    expect(readCount('شاي ربيع 12 * 100 خيط').kind).toBe('piece')
    // Tatweel, a second size after a slash, and a dot before the unit.
    expect(readCount('حليب 24 * 200 مـــل').unitWord).toBe('مل')
    expect(readCount('بيبسي علب 24 * 320 /315 مل').kind).toBe('ml')
    expect(readCount('ايسكريم 24 *53.جم').kind).toBe('g')
    expect(readCount('سكر الاسرة 5 كجم')).toBe(null)
  })

  it('takes the count with a unit, outside brackets, when there are several', () => {
    expect(readCount('بطاطس مقلية ( 9 * 9 ) 10 * 1 كجم').text).toBe('10 * 1')
    expect(readCount('لب مانجو (4*250جم) 16 * 1 كجم').text).toBe('16 * 1')
  })

  it('never reads sizes or model numbers as a count', () => {
    expect(readCount('سفرة الباشا 100 * 110 سم')).toBe(null)
    expect(readCount('قفل رقم 266 * 63 مل')).toBe(null)
    expect(readCount('دبابيس روكو مقاس 6*26')).toBe(null)
  })
})

describe('stripCount', () => {
  it('removes only the first number of the count', () => {
    expect(stripCount('مياه نوفا 24 * 330 مل')).toBe('مياه نوفا 330 مل')
    expect(stripCount('حليب لونا مكثف محلى 24 * 2 * 395 جم')).toBe(
      'حليب لونا مكثف محلى 2 * 395 جم',
    )
    expect(stripCount('سكر 5 كجم')).toBe('سكر 5 كجم')
  })
})

describe('stripCount with drop', () => {
  it('drops more than one number', () => {
    expect(stripCount('هاريبو روليت 12 * 24 * 25 جم', 2)).toBe(
      'هاريبو روليت 25 جم',
    )
  })
})

describe('the usual price', () => {
  it('reads the size of names without a count', () => {
    expect(readSize('سكر 5 كجم')).toEqual({ kind: 'g', size: 5000 })
    expect(readSize('مياه 24 * 330 مل')).toBe(null)
  })

  it('is the median of products of a similar size, else of smaller ones', () => {
    const water = { category: 'beverages', kind: 'ml', word: 'مياه' }
    expect(usualPrice(usual, { ...water, size: 500 })).toBeCloseTo(1 / 600)
    // No 5 L water of a similar size: the smaller water bottles.
    expect(usualPrice(usual, { ...water, size: 5000 })).toBeCloseTo(1 / 600)
    expect(usualPrice(usual, { ...water, size: 5000, category: 'toys' })).toBe(
      undefined,
    )
  })

  it('says whether a price is for one piece or the whole pack', () => {
    const readings = (forOne, count) => ({
      forOne,
      forWhole: forOne / count,
      usual: 1,
    })
    expect(priceSays(readings(1, 24))).toBe('one')
    expect(priceSays(readings(24, 24))).toBe('whole')
    // Five times the usual price could be a dear brand: not far enough to tell.
    expect(priceSays(readings(5, 6))).toBe('unsure')
    expect(priceSays(readings(1.3, 2))).toBe('unsure')
    expect(priceSays(null)).toBe('unsure')
  })
})

describe('decideCount', () => {
  it('drops the count of single pieces sold from a carton', () => {
    expect(shownName('مياه صفاء مكة 28 * 600 مل', 1)).toBe(
      'مياه صفاء مكة 600 مل',
    )
    expect(shownName('بيبسي علب 24 * 320 مل', 2.5)).toBe('بيبسي علب 320 مل')
    expect(
      shownName('جبنة مثلثات البقرة الضاحكة 32 * 240 جم', 9, 'dairy'),
    ).toBe('جبنة مثلثات البقرة الضاحكة 240 جم')
    // A small count: the price of one 5 L bottle.
    expect(shownName('مياه صفاء مكة 4 * 5 لتر', 4)).toBe('مياه صفاء مكة 5 لتر')
  })

  it('keeps the inner pack of three factors', () => {
    expect(
      shownName('حليب لونا مكثف محلى 24 * 2 * 395 جم', 13.95, 'dairy'),
    ).toBe('حليب لونا مكثف محلى 2 * 395 جم')
  })

  it('drops down to one piece when the price fits it, for three factors', () => {
    const sweets = (posName, price) => product(posName, price, 'sweets')
    const candy = usualPrices(
      ['أ', 'ب', 'ج', 'د', 'هـ', 'و'].map((brand) =>
        sweets(`حلوى ${brand} 25 جم`, 1.5),
      ),
    )
    const shown = (posName, price) => {
      const { decision, drop } = decideCount(sweets(posName, price), candy)
      return decision === 'strip' ? stripCount(posName, drop) : posName
    }
    // 1.50 SAR is one 25 g roll, not 24.
    expect(shown('حلوى روليت 12 * 24 * 25 جم', 1.5)).toBe('حلوى روليت 25 جم')
    // 36 SAR is the pack of 24 rolls: the inner pack stays.
    expect(shown('حلوى روليت 12 * 24 * 25 جم', 36)).toBe(
      'حلوى روليت 24 * 25 جم',
    )
    // No usual price to compare with: the inner pack stays.
    expect(shownName('مناديل فاين 6 * 4 * 130 منديل', 12, 'paper')).toBe(
      'مناديل فاين 4 * 130 منديل',
    )
  })

  it('keeps the count of promo packs and of names with كرتون', () => {
    expect(
      decideCount(product('لبنة المراعي عرض 3 * 180 جم', 12, 'dairy'), usual),
    ).toMatchObject({
      decision: 'keep',
      reason: 'promo',
    })
    expect(
      decideCount(product('جبنة كيري 2 + 1 * 150 جم', 12, 'dairy'), usual),
    ).toMatchObject({
      decision: 'keep',
      reason: 'promo',
    })
    expect(
      decideCount(
        product('اندومي دجاج كرتون صغير 40*70 جم', 48, 'canned'),
        usual,
      ),
    ).toMatchObject({ decision: 'keep', reason: 'the word كرتون' })
  })

  it('asks the family about a small pack the price cannot decide', () => {
    // 3 labneh of 180 g at 13.50: 3 times the usual price for one, the usual price for three.
    expect(
      decideCount(
        product('لبنة المراعي فاخر 3 * 180 جم', 13.5, 'dairy'),
        usual,
      ),
    ).toMatchObject({
      decision: 'keep',
      reason: 'unsure',
      ask: true,
    })
  })

  it('keeps the count, and asks, when the price is for the whole carton', () => {
    expect(
      decideCount(product('مشروب كوكا 24 * 320 مل', 60), usual),
    ).toMatchObject({
      decision: 'keep',
      reason: 'price: whole',
      ask: true,
    })
  })

  it('keeps numbers with no unit, except a size of 100 or more in food and drink', () => {
    expect(shownName('قدر المنيوم مصري 8*3', 10, 'housewares')).toBe(
      'قدر المنيوم مصري 8*3',
    )
    expect(shownName('عصير صن بلس نكتار تفاح 27 * 200', 1)).toBe(
      'عصير صن بلس نكتار تفاح 200',
    )
    expect(shownName('منشفة باكستاني 90 * 180', 18, 'clothing')).toBe(
      'منشفة باكستاني 90 * 180',
    )
    expect(shownName('دجاج رضوى ثنائي 600*2', 24, 'frozen')).toBe(
      'دجاج رضوى ثنائي 600*2',
    )
  })

  it('never touches sizes, piece counts or model numbers', () => {
    expect(decideCount(product('سفرة 100 * 110 سم', 5, 'paper'), usual)).toBe(
      null,
    )
    expect(decideCount(product('جبنة مثلثات 16 قطعة', 9, 'dairy'), usual)).toBe(
      null,
    )
    expect(
      decideCount(product('قفل رقم 231 * 63 مل', 5, 'electrical'), usual),
    ).toBe(null)
  })
})
