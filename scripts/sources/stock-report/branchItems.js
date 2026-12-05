// Pure helpers that turn the branch item files (data-source/branches/) into the products of the
// site. scripts/build-products.js uses them, and branchItems.test.js tests them.
import { normalizeText } from '../../../src/lib/productSearch.js'

// Each branch file, with the id the branch has in src/data/store.json.
export const BRANCH_FILES = {
  mahamid: 'al-mahamid',
  kilo14: 'kilo-14',
  hamdaniyah: 'al-hamdaniyah',
  harazat: 'al-harazat',
}

// The units of the POS, and the key the site's texts use for each ("products.units" in ar.json
// and en.json). "كيلو" means the price is for one kilo.
export const UNITS = {
  حبة: 'piece',
  كيلو: 'kg',
  كيس: 'bag',
  ربطة: 'bundle',
  علبة: 'box',
  جالون: 'gallon',
  رول: 'roll',
  كرت: 'card',
  شدة: 'pack',
  كرتون: 'carton',
  بكت: 'packet',
  درزن: 'dozen',
  طقم: 'set',
  بالة: 'bale',
  تنك: 'tin',
  سطل: 'bucket',
  طبق: 'tray',
  شريط: 'strip',
  نص: 'halfTray',
  قطمة: 'sack',
  ضرف: 'sachet',
}

// The unit key of a POS unit. An empty or unknown unit counts as one piece.
export function unitKey(unit) {
  return UNITS[unit?.trim()] ?? 'piece'
}

// A branch shows an item only when it is in stock and has a price. The price already includes
// 15% VAT: it is never added again.
export function isShown(item) {
  return item.inStock === true && item.price !== null
}

// The POS name without tatweel ("فطــائر" -> "فطائر") and with single spaces.
export function cleanName(name) {
  return name.replace(/ـ/g, '').replace(/\s+/g, ' ').trim()
}

// A name reduced for comparing two names of the same product: without the shop's carton count
// ("6 * 1800 جم" -> "1800 جم", "100 غ * 22" -> "100 غ"), brackets and spaces.
export function nameKey(name) {
  return cleanName(name)
    .replace(/\d+(?:\.\d+)?\s*[*×]\s*/g, '')
    .replace(/[*×]\s*\d+(?:\.\d+)?/g, '')
    .replace(/[*×()\s]/g, '')
}

// Whether the website name of 22 Nov is the same product as the POS name, the carton counts
// aside.
export function matchesWebsiteName(posName, websiteName) {
  return Boolean(websiteName) && nameKey(websiteName) === nameKey(posName)
}

// The name the site shows. The POS adds the carton count to many names ("حليب نيدو بودرة 6 * 1800
// جم" for one 1800 g tin), so the website name of 22 Nov is used when it is the same product
// with only the carton count missing. Otherwise the POS name, cleaned (the build then decides
// about a leading count with scripts/sources/stock-report/cartonCounts.js).
export function displayName(posName, websiteName) {
  return matchesWebsiteName(posName, websiteName)
    ? cleanName(websiteName)
    : cleanName(posName)
}

// Joins the branch files into one entry per product id: the item (its name, unit, group and
// category are the same in every file) and its price in each branch that shows it.
// files is [{ branchId, items }]. Products no branch shows are left out.
export function mergeBranches(files) {
  const byId = new Map()
  for (const { branchId, items } of files) {
    for (const item of items) {
      if (!isShown(item)) continue
      if (!byId.has(item.id)) byId.set(item.id, { item, prices: {} })
      byId.get(item.id).prices[branchId] = item.price
    }
  }
  return [...byId.values()]
}

// POS codes that are not products a customer can order: deleted items and the till's
// "assorted items" codes.
const NOT_PRODUCTS =
  /^(محذو+ف|اصناف متنوع|اواني منزليه متنوع|ادوات منزليه متنوع|اكسسوارات متنوع)/

// A name with no letter at all, like "00", is not a product either.
export function isNotAProduct(name) {
  return NOT_PRODUCTS.test(normalizeText(name)) || !/\p{L}/u.test(name)
}

// Nafhat Bun is not part of the site (its data is in extras/nafhat-bun/): its POS section, and
// its own products sold in the other sections ("حنا يمني نفحة بن").
export function isNafhatBun(item) {
  return item.posGroup === 'قسم نفحة بن' || item.name.includes('نفحة بن')
}

const ATTARA_GROUP = 'قسم العطارة و المكسرات'
const HOUSEWARES_GROUP = 'خردوات / اواني منزلية'

// The Attara category (عطارة: بهارات ومكسرات وأعشاب) has the id "spices".
export const ATTARA = 'spices'
// Products that fit no category end up here ("منتجات متنوعة").
export const CATCH_ALL = 'other'

// The Nafhat Bun categories of the old data, and the site category each one matches.
const NAFHAT_CATEGORIES = {
  'nb-spices': ATTARA,
  'nb-herbs': ATTARA,
  'nb-nuts': ATTARA,
  'nb-dates': ATTARA,
  'nb-coffee-tea': 'tea-coffee',
  'nb-grains': 'tea-coffee',
  'nb-care': 'personal-care',
  'nb-honey-oils': 'oils',
}

// The category of the first rule whose words start the name, or null. rules come from
// data/category-rules.json: [{ category, starts: ['شامبو', 'زيت شعر', ...], contains: [...] }],
// the more precise words first. A word only counts as a whole word: "زيت" does not start "زيتون".
export function matchRule(name, rules) {
  const text = `${normalizeText(name)} `
  for (const rule of rules) {
    for (const start of rule.starts) {
      if (text.startsWith(`${normalizeText(start)} `)) return rule.category
    }
  }
  return null
}

// The category of the first rule with a "contains" word anywhere in the name, or null: for names
// that start with a brand, like "سوما غسول للوجه". Used only when nothing else decides.
export function matchWord(name, rules) {
  const text = ` ${normalizeText(name)} `
  for (const rule of rules) {
    for (const word of rule.contains ?? []) {
      if (text.includes(` ${normalizeText(word)} `)) return rule.category
    }
  }
  return null
}

// The site category of an item, in this order:
// 1. moved into Attara (data/attara-moves.json),
// 2. the category of the 22 Nov data, when the item was there ("old data"),
// 3. the keyword rules (data/category-rules.json),
// 4. the site category of an old Nafhat Bun category,
// 5. the POS group: the Attara section goes to Attara, unless a "contains" word of the keyword
//    rules says otherwise (wafers and chocolate are sold there too),
// 6. the suggested category (from similar names),
// 7. the POS group: housewares,
// 8. a "contains" word of the keyword rules,
// 9. the catch-all category.
export function chooseCategory(item, { attaraIds, rules }) {
  const suggested = item.category
  const isNafhatCategory = Boolean(suggested?.startsWith('nb-'))
  if (attaraIds.has(item.id)) return ATTARA
  if (item.categorySource === 'old data' && suggested && !isNafhatCategory) {
    return suggested
  }
  const ruled = matchRule(item.name, rules)
  if (ruled) return ruled
  if (NAFHAT_CATEGORIES[suggested]) return NAFHAT_CATEGORIES[suggested]
  if (item.posGroup === ATTARA_GROUP)
    return matchWord(item.name, rules) ?? ATTARA
  if (suggested && !isNafhatCategory) return suggested
  if (item.posGroup === HOUSEWARES_GROUP) return 'housewares'
  return matchWord(item.name, rules) ?? CATCH_ALL
}
