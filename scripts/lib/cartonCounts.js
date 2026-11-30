// The shop's carton count in product names. The POS often puts the number of pieces in a carton
// before the size: "مياه نوفا 24 * 330 مل" is one 330 ml bottle, sold from a carton of 24. But
// some names really are packs sold as one ("بسكويت 4 * 93 جم", "كرتون 40 * 70 جم"), and no
// simple rule tells them apart.
//
// The website names of 22 Nov show what to do for about 9,000 of these names: they either drop the
// leading "24 *" or keep it. learnCountRule learns from them: for a new name it looks at the 22 Nov
// names that look the most alike (the same count, the same unit after the size, and so on) and
// follows what most of them did, but only when nearly all of them agree. The names it is not
// sure about go to the family (price-check.md).
// Pure functions: cartonCounts.test.js tests them.
import { cleanName } from './branchItems.js'

// The first count of a name: a whole number, a star, and one or more numbers after it
// ("24 * 330", "12*1", "6 * 6 * 70"). The number may not follow another number or star.
const COUNT = /(?<![\d.*×])(\d+)((?:\s*[*×]\s*\d+(?:\.\d+)?)+)/

// The units that can follow the size: what they measure and how many grams or milliliters one is.
const SIZE_UNITS = {
  جم: { kind: 'g', size: 1 },
  جرام: { kind: 'g', size: 1 },
  غم: { kind: 'g', size: 1 },
  غرام: { kind: 'g', size: 1 },
  غ: { kind: 'g', size: 1 },
  ج: { kind: 'g', size: 1 },
  كجم: { kind: 'g', size: 1000 },
  كيلو: { kind: 'g', size: 1000 },
  كغ: { kind: 'g', size: 1000 },
  كغم: { kind: 'g', size: 1000 },
  ك: { kind: 'g', size: 1000 },
  مل: { kind: 'ml', size: 1 },
  ملي: { kind: 'ml', size: 1 },
  لتر: { kind: 'ml', size: 1000 },
  ل: { kind: 'ml', size: 1000 },
}
// Words after the size that count pieces ("24 * 100 كيس" is 100 tea bags).
const PIECE_WORDS = new Set([
  'حبة',
  'حبات',
  'حبه',
  'خيط',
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
])
// Words that say the product is a pack or an offer.
const PACK_WORDS = ['كرتون', 'شد', 'شدة', 'باكت', 'بكت', 'ربطة', 'عرض']

function unitOf(word) {
  if (SIZE_UNITS[word]) return SIZE_UNITS[word]
  if (PIECE_WORDS.has(word)) return { kind: 'piece', size: 1 }
  return { kind: 'none', size: 1 }
}

// "مياه نوفا 24 * 330 مل" -> { count: 24, factors: 2, size: 330, kind: 'ml', unitWord: 'مل',
// wordsAfter: 0, index, text: '24 * 330' }, or null for a name without a count. size is in grams,
// milliliters or pieces. unitWord is the word right after the numbers ("end" when the name ends
// there, "other" when something else follows), and wordsAfter how many words follow that.
// index is where the count starts in the cleaned name (cleanName).
export function readCount(posName) {
  const name = cleanName(posName)
  const match = name.match(COUNT)
  if (!match) return null
  const numbers = match[0].split(/[*×]/).map(Number)
  const rest = name.slice(match.index + match[0].length)
  const word = rest.match(/^\s*([ء-ي]+)/)
  const unitWord = word ? word[1] : rest.trim() === '' ? 'end' : 'other'
  const after = (word ? rest.slice(word[0].length) : rest).trim()
  const unit = unitOf(unitWord)
  return {
    count: numbers[0],
    factors: numbers.length,
    size: numbers.at(-1) * unit.size,
    kind: unit.kind,
    unitWord,
    wordsAfter: after === '' ? 0 : after.split(' ').length,
    index: match.index,
    text: match[0],
  }
}

// The name without its leading count: "مياه 24 * 330 مل" -> "مياه 330 مل". Only the first
// "24 *" goes; other numbers stay ("6 * 4 * 130 منديل" -> "4 * 130 منديل").
export function stripCount(posName) {
  const name = cleanName(posName)
  const count = readCount(name)
  if (!count) return name
  const kept = count.text.replace(/^\d+\s*[*×]\s*/, '')
  return cleanName(
    name.slice(0, count.index) +
      kept +
      name.slice(count.index + count.text.length),
  )
}

const withoutSpaces = (name) => cleanName(name).replace(/\s/g, '')

// What the 22 Nov website did with the count of a POS name: 'strip' (its name has no leading
// count), 'keep' (the same name), or null (no count, no 22 Nov name, or another name).
export function countLabel(posName, websiteName) {
  if (!websiteName || !readCount(posName)) return null
  if (withoutSpaces(websiteName) === withoutSpaces(posName)) return 'keep'
  if (withoutSpaces(websiteName) === withoutSpaces(stripCount(posName))) {
    return 'strip'
  }
  return null
}

function median(numbers) {
  const sorted = [...numbers].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

const lowestPrice = (product) => Math.min(...Object.values(product.prices))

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

// The usual price of each kind of product: "category kind" -> the median price per gram,
// milliliter or piece of the products of that category whose name has a size and no count
// (at least 5 of them).
export function usualPrices(products) {
  const perKey = new Map()
  for (const product of products) {
    const size = readSize(product.name)
    if (!size?.size) continue
    const key = `${product.category} ${size.kind}`
    if (!perKey.has(key)) perKey.set(key, [])
    perKey.get(key).push(lowestPrice(product) / size.size)
  }
  const usual = new Map()
  for (const [key, prices] of perKey) {
    if (prices.length >= 5) usual.set(key, median(prices))
  }
  return usual
}

// The price per gram, milliliter or piece under both readings of the name: the price is for one
// piece (330 ml), or for the whole count (24 * 330 ml). usual is the usual price of the category,
// or undefined.
export function readings(product, usual) {
  const count = readCount(product.posName)
  const forOne = count.size > 0 ? lowestPrice(product) / count.size : null
  return {
    count,
    forOne,
    forWhole: forOne === null ? null : forOne / count.count,
    usual: usual.get(`${product.category} ${count.kind}`),
  }
}

// How far apart two prices are: 2 and 4 are as far apart as 10 and 20.
function distance(a, b) {
  return Math.abs(Math.log(a / b))
}

// What the classifier looks at for a product with a count. product is { posName, category,
// prices }, usual comes from usualPrices.
export function countFeatures(product, usual) {
  const {
    count,
    forOne,
    forWhole,
    usual: usualPrice,
  } = readings(product, usual)
  const words = cleanName(product.posName).split(' ')
  let price = 'unknown'
  if (forOne !== null && usualPrice !== undefined && count.kind !== 'none') {
    price =
      distance(forOne, usualPrice) <= distance(forWhole, usualPrice)
        ? 'one'
        : 'whole'
  }
  return {
    factors: count.factors > 2 ? '3+' : '2',
    count: count.count,
    unitWord: count.unitWord,
    // The size, roughly: "ml under 250", "g from 1000".
    size: sizeGroup(count),
    wordsAfter: String(Math.min(count.wordsAfter, 2)),
    packWord: PACK_WORDS.find((word) => words.includes(word)) ?? 'none',
    // Which reading gives a usual price for the category: one piece, or the whole count.
    price,
  }
}

function sizeGroup({ kind, size }) {
  if (kind !== 'g' && kind !== 'ml') return kind
  if (size < 50) return `${kind} <50`
  if (size < 250) return `${kind} <250`
  if (size < 1000) return `${kind} <1000`
  return `${kind} 1000+`
}

// The groups of alike products, from the most alike to the least. The classifier uses the first
// group with enough examples.
const GROUPS = [
  ['factors', 'count', 'unitWord', 'wordsAfter', 'packWord', 'price'],
  ['factors', 'count', 'unitWord', 'wordsAfter', 'packWord'],
  ['factors', 'count', 'unitWord', 'wordsAfter'],
  ['factors', 'count', 'unitWord'],
  ['factors', 'count', 'size'],
  ['factors', 'count'],
  ['factors'],
]
// A group with fewer examples than this says too little.
const MIN_EXAMPLES = 5
// The classifier decides only when this share of the alike examples agree (85 out of 100).
export const SURE = 0.85

// Learns from examples [{ features, label: 'strip' | 'keep' }] and gives back a function that
// tells, for the features of a new name, how the most alike examples were treated:
// { strip, keep } (how many of each).
export function learnCountRule(examples) {
  // A count with fewer examples (like 266 in "قفل رقم 266 * 63 مل") joins the other rare ones.
  const perCount = new Map()
  for (const { features } of examples) {
    perCount.set(features.count, (perCount.get(features.count) ?? 0) + 1)
  }
  const withGroupedCount = (features) => ({
    ...features,
    count:
      perCount.get(features.count) >= MIN_EXAMPLES
        ? String(features.count)
        : 'rare',
  })
  const keyOf = (keys, features) => keys.map((key) => features[key]).join(' | ')

  // For each group: the key of alike features -> { strip, keep }.
  const tables = GROUPS.map(() => new Map())
  for (const example of examples) {
    const features = withGroupedCount(example.features)
    GROUPS.forEach((keys, index) => {
      const key = keyOf(keys, features)
      const tally = tables[index].get(key) ?? { strip: 0, keep: 0 }
      tally[example.label] += 1
      tables[index].set(key, tally)
    })
  }

  return (newFeatures) => {
    const features = withGroupedCount(newFeatures)
    for (const [index, keys] of GROUPS.entries()) {
      const tally = tables[index].get(keyOf(keys, features))
      if (tally && tally.strip + tally.keep >= MIN_EXAMPLES) return tally
    }
    return { strip: 0, keep: 0 }
  }
}

// 'strip', 'keep', or null when the alike examples do not agree enough.
export function decideCount({ strip, keep }) {
  const total = strip + keep
  if (total === 0) return null
  if (strip / total >= SURE) return 'strip'
  if (keep / total >= SURE) return 'keep'
  return null
}

// Checks the classifier on examples it has not learned from: it learns from the others, then
// decides the held-out ones. Gives { heldOut, decided, agreed, agreement }: agreement is the
// share of its decisions that match what the 22 Nov website did.
export function checkCountRule(examples, isHeldOut) {
  const guess = learnCountRule(
    examples.filter((example) => !isHeldOut(example.id)),
  )
  const heldOut = examples.filter((example) => isHeldOut(example.id))
  const decisions = heldOut
    .map((example) => ({
      label: example.label,
      decision: decideCount(guess(example.features)),
    }))
    .filter(({ decision }) => decision !== null)
  const agreed = decisions.filter(
    ({ label, decision }) => label === decision,
  ).length
  return {
    heldOut: heldOut.length,
    decided: decisions.length,
    agreed,
    agreement: decisions.length === 0 ? 0 : agreed / decisions.length,
  }
}
