// The shop's carton count in product names. The POS often puts the number of pieces in a carton
// before the size: "بيبسي علب 24 * 320 مل" at 2.50 SAR is one can, sold from a carton of 24. A
// customer reads "24 * 320 مل" as the whole carton, so the count leaves the name, by this rule:
// 1. Three or more factors ("24 * 2 * 395 جم"): only the first one goes ("2 * 395 جم", the pack
//    a customer buys), unless the price fits a single piece clearly better than the inner pack
//    ("12 * 24 * 25 جم" at 1.50 SAR is one 25 g roll): then only the last size stays ("25 جم").
// 2. Two factors with a count of 6 or more ("24 * 320 مل"): the count goes. A count of 1 says
//    nothing and goes too.
// 3. Two factors with a count of 5 or less ("3 * 180 جم"): often a pack sold as one. The count
//    stays when the name says so (عرض, "+", مجانا, هدية); otherwise the price decides, and when it
//    cannot, the count stays and the family is asked (price-check.md).
// 4. The price check, after the rule: a price that only makes sense for the whole pack (far
//    above the usual price for one piece) keeps the count, and the family is asked.
// 5. Numbers that are part of the product stay: sizes ("100 * 150 سم"), model numbers ("رقم 266
//    * 63"), and numbers with no unit after them ("قدر 8 * 3" could be a pot size, "( 9 * 9 )" the
//    cut of fries). Only in food and drink, where "صن بلس 27 * 200" can only be 27 juices of 200 ml, a
//    count with no unit goes when the number after it is 100 or more.
// Pure functions: cartonCounts.test.js tests them.
import { cleanName } from './branchItems.js'
import { hasCartonWord } from './pickupOnly.js'

// "24 * 330", "12*1", "6 * 6 * 70": a whole number, a star, and one or more numbers after it. The
// first number may not follow another number or star.
const COUNT = /(?<![\d.*×])(\d+)((?:\s*[*×]\s*\d+(?:\.\d+)?)+)/g

// The units that can follow the size: what they measure and how many grams or milliliters one is.
// The POS has some spelling mistakes ("حم" for جم, "ملل" for مل), which are units too.
const SIZE_UNITS = {
  جم: { kind: 'g', size: 1 },
  جرام: { kind: 'g', size: 1 },
  غم: { kind: 'g', size: 1 },
  غرام: { kind: 'g', size: 1 },
  غ: { kind: 'g', size: 1 },
  ج: { kind: 'g', size: 1 },
  حم: { kind: 'g', size: 1 },
  جمم: { kind: 'g', size: 1 },
  جر: { kind: 'g', size: 1 },
  جرم: { kind: 'g', size: 1 },
  كجم: { kind: 'g', size: 1000 },
  كيلو: { kind: 'g', size: 1000 },
  كغ: { kind: 'g', size: 1000 },
  كغم: { kind: 'g', size: 1000 },
  ك: { kind: 'g', size: 1000 },
  كج: { kind: 'g', size: 1000 },
  كم: { kind: 'g', size: 1000 },
  مل: { kind: 'ml', size: 1 },
  ملي: { kind: 'ml', size: 1 },
  ملل: { kind: 'ml', size: 1 },
  لتر: { kind: 'ml', size: 1000 },
  ليتر: { kind: 'ml', size: 1000 },
  اتر: { kind: 'ml', size: 1000 },
  ل: { kind: 'ml', size: 1000 },
  جالون: { kind: 'ml', size: 3785 },
  // Ounces: compared only with other ounces.
  اونز: { kind: 'oz', size: 1 },
}
// Words after the size that count pieces ("24 * 100 كيس" is a box of 100 tea bags).
const PIECE_WORDS = new Set([
  'حبة',
  'حبات',
  'حبه',
  'جبة',
  'خيط',
  'حيط',
  'كيس',
  'اكياس',
  'ظرف',
  'منديل',
  'مناديل',
  'قطعة',
  'قطع',
  'رول',
  'فوطة',
  'فوط',
  'كبسولة',
  'كبسولات',
  'حفاضة',
  'حفاظة',
  'حفاض',
  'كوب',
  'ورقة',
  'مفرش',
  'شريحة',
  'قرص',
  'علبة',
  'علبه',
  'باكت',
  'حفاظه',
  'حفاضه',
])
// Units of length: the numbers before them measure the product ("سفرة 100 * 110 سم").
const LENGTH_WORDS = new Set(['سم', 'مم', 'م', 'متر', 'انش', 'ياردة', 'سنتي'])
// Words that make the numbers after them part of the product ("قفل رقم 266 * 63 مل").
const PRODUCT_NUMBER_WORDS = new Set(['رقم', 'مقاس', 'موديل'])
// Signs that a small pack is sold as one: an offer, "2 + 1", something free.
const PROMO = /عرض|مجان|هدية|هديه|\+/
// The food and drink categories (src/data/categories.json), for rule 5.
const FOOD_AND_DRINK = new Set([
  'dairy',
  'frozen',
  'beverages',
  'sweets',
  'canned',
  'oils',
  'tea-coffee',
  'spices',
])
// In food and drink, a number this big after a count with no unit is a size in grams or
// milliliters ("27 * 200").
const SIZE_WITHOUT_UNIT = 100

function unitOf(word) {
  if (SIZE_UNITS[word]) return SIZE_UNITS[word]
  if (PIECE_WORDS.has(word)) return { kind: 'piece', size: 1 }
  return { kind: 'none', size: 1 }
}

// Whether the numbers at this place of the name are part of the product: after رقم or مقاس,
// or followed by a unit of length.
function isPartOfProduct(name, match, unitWord) {
  const wordBefore = name.slice(0, match.index).trim().split(' ').at(-1)
  return PRODUCT_NUMBER_WORDS.has(wordBefore) || LENGTH_WORDS.has(unitWord)
}

// Whether this place of the name is inside brackets: "لب مانجو (4*250جم) 16 * 1 كجم".
function isInBrackets(name, index) {
  const before = name.slice(0, index)
  return before.split('(').length > before.split(')').length
}

// The carton count of a name: the first "24 * 330" that is not part of the product. When there
// are several, the first one with a unit after it and outside brackets is the count
// ("بطاطس 9 * 9 مقلية 10 * 1 كجم": 9 * 9 is the cut, 10 the count), else the first one with a
// unit, else the first one.
// "مياه نوفا 24 * 330 مل" -> { count: 24, factors: 2, inner: 330, size: 330, kind: 'ml',
// unitWord: 'مل', index, text: '24 * 330' }, or null when there is none.
// inner is the numbers after the count multiplied, and size what one piece holds in grams,
// milliliters, pieces or ounces ("12 * 100 * 1.5 جم" -> 150). unitWord is the word right after
// the numbers ("end" when the name ends there, "other" when something else follows, like "+");
// kind is 'none' when that is not a unit. index is where the count starts in the cleaned name.
export function readCount(posName) {
  const name = cleanName(posName)
  const counts = []
  for (const match of name.matchAll(COUNT)) {
    // A second size after a slash belongs to the size ("24 * 320 /315 مل"), and so does a dot
    // before the unit ("24 *53.جم").
    const rest = name
      .slice(match.index + match[0].length)
      .replace(/^\s*\/\s*\d+(?:\.\d+)?/, '')
      .replace(/^\.(?=[ء-ي])/, '')
    const word = rest.match(/^\s*([ء-ي]+)/)
    const unitWord = word ? word[1] : rest.trim() === '' ? 'end' : 'other'
    if (isPartOfProduct(name, match, unitWord)) continue
    const numbers = match[0].split(/[*×]/).map(Number)
    const unit = unitOf(unitWord)
    const inner = numbers.slice(1).reduce((product, number) => product * number)
    counts.push({
      count: numbers[0],
      factors: numbers.length,
      inner,
      numbers,
      size: inner * unit.size,
      kind: unit.kind,
      unitWord,
      index: match.index,
      text: match[0],
    })
  }
  const hasUnit = (count) => count.kind !== 'none'
  return (
    counts.find(
      (count) => hasUnit(count) && !isInBrackets(name, count.index),
    ) ??
    counts.find(hasUnit) ??
    counts[0] ??
    null
  )
}

// The name without its carton count: "مياه 24 * 330 مل" -> "مياه 330 مل". By default only the
// first number goes; the inner pack stays ("مناديل 6 * 4 * 130 منديل" -> "مناديل 4 * 130 منديل").
// With drop = 2 the numbers go until one is left ("12 * 24 * 25 جم" -> "25 جم").
export function stripCount(posName, drop = 1) {
  const name = cleanName(posName)
  const count = readCount(name)
  if (!count) return name
  const kept = count.text.replace(
    new RegExp(String.raw`^(?:\d+(?:\.\d+)?\s*[*×]\s*){${drop}}`),
    '',
  )
  return cleanName(
    name.slice(0, count.index) +
      kept +
      name.slice(count.index + count.text.length),
  )
}

function median(numbers) {
  const sorted = [...numbers].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

const lowestPrice = (product) => Math.min(...Object.values(product.prices))
const firstWord = (name) => cleanName(name).split(' ')[0]

// The size of a name without a count: "سكر 5 كجم" -> { kind: 'g', size: 5000 }, or null.
export function readSize(name) {
  if (/[*×]/.test(name)) return null
  const matches = [...name.matchAll(/(\d+(?:\.\d+)?)\s*([ء-ي]+)/g)]
  for (const match of matches.reverse()) {
    const unit = unitOf(match[2])
    if (unit.kind !== 'none') {
      return { kind: unit.kind, size: Number(match[1]) * unit.size }
    }
  }
  return null
}

// A group needs this many products for its median to mean something.
const MIN_GROUP = 5
// Products count as a similar size when one is at most this many times the other.
const SIMILAR_SIZE = 2

// The products whose name has a size and no count, grouped for usualPrice: "category kind" and
// "category kind firstWord" -> [{ size, price }], price being per gram, milliliter or piece.
export function usualPrices(products) {
  const groups = new Map()
  const add = (key, entry) => {
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(entry)
  }
  for (const product of products) {
    const size = readSize(product.name)
    if (!size?.size) continue
    const entry = { size: size.size, price: lowestPrice(product) / size.size }
    add(`${product.category} ${size.kind}`, entry)
    add(`${product.category} ${size.kind} ${firstWord(product.name)}`, entry)
  }
  return groups
}

// The usual price per gram, milliliter or piece of a product of this size: the median of the
// products of a similar size with the same first word in the same category ("مياه" in
// beverages), else of the whole category, else of smaller sizes. undefined when there are too
// few.
export function usualPrice(usual, { category, kind, word, size }) {
  const groups = [`${category} ${kind} ${word}`, `${category} ${kind}`].map(
    (key) => usual.get(key) ?? [],
  )
  const isSimilar = (entry) =>
    entry.size <= size * SIMILAR_SIZE && entry.size * SIMILAR_SIZE >= size
  // Products of a similar size first; then, for a size few products have (a 5 L bottle), the
  // smaller ones. Those cost more per gram, so this leans to "the price is for one piece".
  const isSmaller = (entry) => entry.size < size
  for (const choose of [isSimilar, isSmaller]) {
    for (const group of groups) {
      const prices = group.filter(choose).map((entry) => entry.price)
      if (prices.length >= MIN_GROUP) return median(prices)
    }
  }
  return undefined
}

// The price per gram, milliliter or piece if the price is for one piece (forOne) and if it is for
// the whole count (forWhole), and the usual price of that size. null when there is no unit or
// no usual price.
// size is what one piece holds; it is the whole inner pack unless a smaller one is asked for.
export function priceReadings(product, count, usual, size = count.size) {
  if (count.kind === 'none' || !size) return null
  const usualOne = usualPrice(usual, {
    category: product.category,
    kind: count.kind,
    word: firstWord(product.posName),
    size,
  })
  if (usualOne === undefined) return null
  const forOne = lowestPrice(product) / size
  return { forOne, forWhole: forOne / count.count, usual: usualOne }
}

// "Far above" the usual price: at least this many times it.
export const FAR = 10
// "Near" the usual price: at least this share of it. A reading "clearly" nearer the usual price
// than the other is at least twice as near.
const NEAR = 0.5
const CLEARLY = 2
// A single piece fits the usual price when it is within this many times it, up or down.
const FITS = 3

// What the price says: 'whole' (it only makes sense for the whole pack: far above the usual
// price for one piece, and near it or above it for the whole pack), 'one' (clearly nearer the
// usual price for one piece than for the whole pack), or 'unsure'.
export function priceSays(readings) {
  if (!readings) return 'unsure'
  const one = readings.forOne / readings.usual
  const whole = readings.forWhole / readings.usual
  if (one >= FAR && whole >= NEAR) return 'whole'
  // How far a ratio is from 1: 2 and 0.5 are as far.
  const away = (ratio) => Math.abs(Math.log(ratio))
  if (away(one) + Math.log(CLEARLY) <= away(whole)) return 'one'
  return 'unsure'
}

// Whether the price fits a single piece (the last number alone: "25 جم") clearly better than
// the inner pack ("24 * 25 جم"). The count has three or more factors.
export function fitsSinglePiece(product, count, usual) {
  const unitSize = count.size / count.inner
  const single = priceReadings(
    product,
    count,
    usual,
    count.numbers.at(-1) * unitSize,
  )
  const pack = priceReadings(product, count, usual)
  if (!single || !pack) return false
  const away = (readings) =>
    Math.abs(Math.log(readings.forOne / readings.usual))
  // It has to fit: within FITS times the usual price, and clearly nearer than the inner pack.
  return (
    away(single) <= Math.log(FITS) &&
    away(single) + Math.log(CLEARLY) <= away(pack)
  )
}

// Whether the price leans to one piece: nearer the usual price for one piece than for the
// whole pack. A name that keeps the count of such a product may mislead.
export function leansToOne(readings) {
  if (!readings) return false
  const away = (price) => Math.abs(Math.log(price / readings.usual))
  return away(readings.forOne) < away(readings.forWhole)
}

// The decision for a name with a carton count. product is { posName, category, prices }, usual
// comes from usualPrices. Gives null without a count, else { decision: 'strip' | 'keep',
// reason, count } and, when the family should look at it, ask: true. The reasons:
//   'three+'       three factors or more: the first one goes
//   'three+: single' three factors or more, and the price fits one piece: only the last size stays
//   'six+'         a count of 6 or more goes
//   'one'          a count of 1 says nothing and goes
//   'price: one'   a small count whose price is for one piece goes
//   'food size'    in food and drink, a count with no unit before a size of 100 or more goes
//   'no unit'      no unit after the numbers: they may be a size or a model (kept)
//   'the word كرتون' a name that says it is a carton (kept)
//   'promo'        a small pack that says it is an offer (kept)
//   'price: whole' the price is for the whole pack (kept, asked)
//   'unsure'       a small count the price cannot decide (kept, asked)
export function decideCount(product, usual) {
  const count = readCount(product.posName)
  if (!count) return null
  if (hasCartonWord(product.posName)) {
    return { decision: 'keep', reason: 'the word كرتون', count }
  }
  if (count.kind === 'none') {
    const isFoodSize =
      FOOD_AND_DRINK.has(product.category) &&
      count.unitWord === 'end' &&
      count.factors === 2 &&
      count.count >= 6 &&
      count.inner >= SIZE_WITHOUT_UNIT
    return isFoodSize
      ? { decision: 'strip', reason: 'food size', count }
      : { decision: 'keep', reason: 'no unit', count }
  }
  const small = count.factors === 2 && count.count <= 5
  if (small && PROMO.test(cleanName(product.posName))) {
    return { decision: 'keep', reason: 'promo', count }
  }
  const says = priceSays(priceReadings(product, count, usual))
  if (says === 'whole' && count.count > 1) {
    return { decision: 'keep', reason: 'price: whole', ask: true, count }
  }
  if (count.factors >= 3) {
    // "numbers.slice(1)" is the inner pack; the price may fit its last number alone better.
    return fitsSinglePiece(product, count, usual)
      ? {
          decision: 'strip',
          reason: 'three+: single',
          drop: count.factors - 1,
          count,
        }
      : { decision: 'strip', reason: 'three+', drop: 1, count }
  }
  if (count.count >= 6) return { decision: 'strip', reason: 'six+', count }
  if (count.count === 1) return { decision: 'strip', reason: 'one', count }
  if (says === 'one') return { decision: 'strip', reason: 'price: one', count }
  return { decision: 'keep', reason: 'unsure', ask: true, count }
}
