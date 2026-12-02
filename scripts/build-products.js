// Turns the branch item files in data-source/branches/ (one per branch, from the POS stock
// reports) into the files the site loads from public/data/:
//   public/data/catalog.json              the categories with their counts per branch, and the
//                                         featured products
//   public/data/products/<category>.json  the products of one category, featured ones first
// Each product appears once, with its price in every branch that has it in stock:
//   { id, name, category, unit, prices: { 'kilo-14': 16.5, 'al-harazat': 17 } }
// The prices already include 15% VAT, exactly as in the files: nothing is added.
// A product with a photo (listed in public/data/photo-credits.json) gets its path as "image".
// The carton counts the POS puts in many names ("مياه 24 * 330 مل" for one bottle) stay or go by
// the rule in scripts/lib/cartonCounts.js, corrected by the family in
// data/checked-carton-counts.json; a name with the word كرتون always keeps it. Cartons and packs
// are marked "pickupOnly": the branches do not deliver them (scripts/lib/pickupOnly.js, corrected
// by data/pickup-only.json). Their names stay as they were before this rule.
// It also writes attara-moves.md and price-check.md, for Ahmed and the family to check.
// Run it with `npm run products` after changing anything in data-source/, data/ or
// src/data/categories.json.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import {
  ATTARA,
  BRANCH_FILES,
  CATCH_ALL,
  chooseCategory,
  cleanName,
  displayName,
  isNafhatBun,
  isNotAProduct,
  mergeBranches,
  nameKey,
  unitKey,
} from './lib/branchItems.js'
import {
  FAR,
  decideCount,
  leansToOne,
  priceReadings,
  readCount,
  stripCount,
  usualPrices,
} from './lib/cartonCounts.js'
import { hasCartonWord, isPickupOnly } from './lib/pickupOnly.js'
import {
  findBranchPriceGaps,
  findSameNameDifferentPrices,
  findVeryHighPrices,
} from './lib/priceChecks.js'
import { markdownText } from './markdown.js'

function projectFile(path) {
  return new URL(`../${path}`, import.meta.url)
}

function readJson(path) {
  return JSON.parse(readFileSync(projectFile(path), 'utf8'))
}

// No spaces or line breaks, so the files stay small.
function writeJson(path, data) {
  writeFileSync(projectFile(path), JSON.stringify(data))
}

const branchFiles = Object.entries(BRANCH_FILES).map(([file, branchId]) => {
  const data = readJson(`data-source/branches/${file}.json`)
  // The files promise prices with VAT included. If one ever does not, stop instead of guessing.
  if (data.pricesIncludeVat !== true) {
    throw new Error(`${file}.json: prices must already include VAT`)
  }
  return { branchId, source: data.source, items: data.items }
})
const websiteNames = readJson('data-source/website-names-2026-11-22.json')
const categories = readJson('src/data/categories.json')
const rules = readJson('data/category-rules.json')
const featuredIds = readJson('data/featured-products.json')
const attaraIds = new Set(readJson('data/attara-moves.json'))
const checkedIds = new Set(readJson('data/checked-prices.json'))
// The family's answers about carton counts: { onePiece: [ids], wholePack: [ids] }. They win over
// the rule.
const countAnswers = readJson('data/checked-carton-counts.json')
// The family's corrections of the pickup-only rules: { add: [posCodes], remove: [posCodes] }.
const pickupOverrides = readJson('data/pickup-only.json')
const credits = readJson('public/data/photo-credits.json')
// The ids hidden by hand: { reason: [ids], ... } -> Set(ids).
const hiddenByHand = new Set(
  Object.values(readJson('data/hidden-products.json')).flat(),
)
const categoryName = Object.fromEntries(
  categories.map((category) => [category.id, category.name_ar]),
)

// Every product a branch shows, once, with its prices; then without the Nafhat Bun section and
// the codes that are not products.
const merged = mergeBranches(branchFiles)
const candidates = merged
  .filter(({ item }) => !isNafhatBun(item) && !isNotAProduct(item.name))
  .map(({ item, prices }) => ({
    id: item.id,
    // Only when the POS reuses a code for two products (the second one is "code-2").
    ...(item.posCode !== item.id && { posCode: item.posCode }),
    // A name with a carton count gets its name below.
    name: readCount(item.name)
      ? cleanName(item.name)
      : displayName(item.name, websiteNames[item.id]),
    posName: item.name,
    category: chooseCategory(item, { attaraIds, rules }),
    unit: unitKey(item.unit),
    prices,
  }))

// Carton counts (scripts/lib/cartonCounts.js). Cartons and packs that are pickup only keep the
// name they had before this rule (the POS name when it has the word كرتون, else the 22 Nov name
// when it is the same product, else the POS name), and a name with the word كرتون keeps its
// count. The others follow the rule, or the family's answer.
// A count of 12 or more kept because the price is for the whole carton makes the product pickup
// only (wholeCartonIds).
const usual = usualPrices(candidates)
const spacingKey = (name) => cleanName(name).replace(/[\s()]/g, '')
// For each name with a count: { decision, reason }; and the ids the family should check.
const countDecisions = new Map()
const askIds = new Set()
const wholeCartonIds = new Set()
for (const product of candidates) {
  if (!readCount(product.posName)) continue
  if (isPickupOnly(product, pickupOverrides)) {
    product.name = hasCartonWord(product.posName)
      ? cleanName(product.posName)
      : displayName(product.posName, websiteNames[product.id])
    continue
  }
  let { decision, reason, ask, drop, count } = decideCount(product, usual)
  if (countAnswers.onePiece.includes(product.id)) {
    decision = 'strip'
    drop = 1
    reason = 'family: one piece'
    ask = false
  }
  if (countAnswers.wholePack.includes(product.id)) {
    decision = 'keep'
    reason = 'family: whole pack'
    ask = false
  }
  product.name =
    decision === 'strip'
      ? stripCount(product.posName, drop)
      : cleanName(product.posName)
  // The 22 Nov name, when it is this very name with better spaces and brackets ("رقم (2)").
  const websiteName = websiteNames[product.id]
  if (websiteName && spacingKey(websiteName) === spacingKey(product.name)) {
    product.name = cleanName(websiteName)
  }
  countDecisions.set(product.id, { decision, reason })
  if (ask) askIds.add(product.id)
  const pricedAsWhole =
    reason === 'price: whole' || reason === 'family: whole pack'
  if (pricedAsWhole && count.count >= 12) wholeCartonIds.add(product.id)
}
// The price checks. Flagged products stay hidden until the family has checked them and their id
// is in data/checked-prices.json.
const flags = {
  sameNameDifferentPrices: findSameNameDifferentPrices(candidates),
  branchPriceGaps: findBranchPriceGaps(candidates),
  veryHighPrices: findVeryHighPrices(candidates),
}
const flaggedIds = new Set(
  Object.values(flags)
    .flat()
    .filter((id) => !checkedIds.has(id)),
)

// A photo only when the product is still the one it shows: same id, and the same name without
// the carton count.
const photoNames = new Map(
  credits.map((credit) => [credit.productId, credit.productName]),
)
function hasPhoto(product) {
  const photoName = photoNames.get(product.id)
  return (
    photoName !== undefined && nameKey(photoName) === nameKey(product.posName)
  )
}

const products = candidates
  .filter((product) => !hiddenByHand.has(product.id))
  .filter((product) => !flaggedIds.has(product.id))
  .map(({ posName, ...product }) => ({
    ...product,
    ...(featuredIds.includes(product.id) && { featured: true }),
    ...(isPickupOnly(
      { ...product, posName, wholeCarton: wholeCartonIds.has(product.id) },
      pickupOverrides,
    ) && {
      pickupOnly: true,
    }),
    ...(hasPhoto({ ...product, posName }) && {
      image: `images/products/${product.id}.webp`,
    }),
  }))

// Featured products in the order of data/featured-products.json. They are for every customer, so
// none may be pickup only.
const featured = featuredIds
  .map((id) => products.find((product) => product.id === id))
  .filter(Boolean)
const pickupOnlyFeatured = featured.filter((product) => product.pickupOnly)
if (pickupOnlyFeatured.length > 0) {
  throw new Error(
    `Featured products that are pickup only: ${pickupOnlyFeatured.map((product) => product.id).join(', ')}`,
  )
}

const branchIds = Object.values(BRANCH_FILES)
// { 'al-mahamid': 6000, ... }: how many of these products each branch has.
function countPerBranch(list) {
  return Object.fromEntries(
    branchIds.map((branchId) => [
      branchId,
      list.filter((product) => product.prices[branchId] !== undefined).length,
    ]),
  )
}

// Old files go first, so a category that no longer exists leaves nothing behind.
rmSync(projectFile('public/data/products'), { recursive: true, force: true })
mkdirSync(projectFile('public/data/products'), { recursive: true })

const catalogCategories = categories.map((category) => {
  const inCategory = products.filter((item) => item.category === category.id)
  const dataFile = `products/${category.id}.json`
  writeJson(`public/data/${dataFile}`, [
    ...featured.filter((item) => item.category === category.id),
    ...inCategory.filter((item) => !item.featured),
  ])
  return {
    id: category.id,
    name: { ar: category.name_ar, en: category.name_en },
    count: inCategory.length,
    counts: countPerBranch(inCategory),
    dataFile,
  }
})

const unknownCategories = products.filter(
  (product) => !categoryName[product.category],
)
if (unknownCategories.length > 0) {
  throw new Error(
    `Products in a category that is not in categories.json: ${unknownCategories
      .slice(0, 5)
      .map((product) => `${product.id} (${product.category})`)
      .join(', ')}`,
  )
}

writeJson('public/data/catalog.json', {
  updatedAt: '2026-11-29',
  source: branchFiles[0].source,
  currency: 'SAR',
  vatIncluded: true,
  vatRate: 0.15,
  productCount: products.length,
  counts: countPerBranch(products),
  categories: catalogCategories,
  featured,
})

// attara-moves.md: the products moved into Attara by data/attara-moves.json.
const moved = products.filter((product) => attaraIds.has(product.id))
writeFileSync(
  projectFile('attara-moves.md'),
  `# Products moved into the Attara category

${moved.length} products on the site moved into "${categoryName[ATTARA]}" by \`data/attara-moves.json\`. To undo one, delete its id from that file and run \`npm run products\`.

| Id | Name |
| --- | --- |
${moved.map((product) => `| ${product.id} | ${markdownText(product.name)} |`).join('\n')}
`,
)

// price-check.md: the hidden products to check, then the pack counts.
const byId = new Map(candidates.map((product) => [product.id, product]))
const branchName = {
  'al-mahamid': 'المحاميد',
  'kilo-14': 'كيلو 14',
  'al-hamdaniyah': 'الحمدانية',
  'al-harazat': 'الحرازات',
}
function pricesText(prices) {
  return Object.entries(prices)
    .map(([branchId, price]) => `${branchName[branchId]} ${price}`)
    .join('، ')
}
function hiddenTable(ids) {
  const rows = ids
    .filter((id) => !checkedIds.has(id))
    .map((id) => byId.get(id))
    .sort((a, b) => a.name.localeCompare(b.name, 'ar'))
    .map(
      (product) =>
        `| ${product.id} | ${markdownText(product.posName)} | ${categoryName[product.category]} | ${pricesText(product.prices)} |`,
    )
  return `| Id | Name in the POS | Category | Price in each branch (SAR, with VAT) |
| --- | --- | --- | --- |
${rows.join('\n')}`
}

// What the carton count rule did to the products on the site: how many names lost the count,
// how many kept it, and why ({ 'six+': 8000, ... }).
const countReasons = {}
let stripped = 0
let kept = 0
for (const product of products) {
  const counted = countDecisions.get(product.id)
  if (!counted) continue
  countReasons[counted.reason] = (countReasons[counted.reason] ?? 0) + 1
  if (counted.decision === 'strip') stripped += 1
  else kept += 1
}

// The carton counts the family should look at, for products on the site.
const asked = products.filter((product) => askIds.has(product.id))
// Important: the price is for the whole pack, or leans to one piece (the count shown may mislead
// a customer). Optional: the rest, small packs where keeping the count is the safe default.
function whyAsked(product) {
  const { posName } = byId.get(product.id)
  const { count, reason } = decideCount({ ...product, posName }, usual)
  if (reason === 'price: whole') return 'whole'
  return leansToOne(priceReadings({ ...product, posName }, count, usual))
    ? 'leans'
    : 'optional'
}
const askedImportant = asked.filter(
  (product) => whyAsked(product) !== 'optional',
)
const askedOptional = asked.filter(
  (product) => whyAsked(product) === 'optional',
)
function perUnit(price, kind) {
  if (price === undefined) return ''
  const shown = kind === 'g' || kind === 'ml' ? price * 100 : price
  const amount = shown < 0.1 ? shown.toPrecision(2) : shown.toFixed(2)
  const unit = { g: '100 g', ml: '100 ml', piece: 'piece', oz: 'ounce' }[kind]
  return `${amount} SAR per ${unit}`
}
function countTable(list) {
  const rows = list
    .map((product) => ({ product, ...byId.get(product.id) }))
    .sort((a, b) => a.product.name.localeCompare(b.product.name, 'ar'))
    .map(({ product, posName }) => {
      const { count } = decideCount({ ...product, posName }, usual)
      const readings = priceReadings({ ...product, posName }, count, usual)
      const asking = whyAsked(product)
      const why =
        asking === 'whole'
          ? `the price looks like the whole pack${product.pickupOnly ? ' (pickup only for now)' : ''}`
          : asking === 'leans'
            ? 'the price leans to one piece, but the name shows the count'
            : 'the price does not tell'
      const onePiece = [
        `"${markdownText(stripCount(posName))}"`,
        perUnit(readings?.forOne, count.kind),
      ]
        .filter(Boolean)
        .join(': ')
      const wholePack = [
        `pack of ${count.count}`,
        perUnit(readings?.forWhole, count.kind),
      ]
        .filter(Boolean)
        .join(': ')
      return `| ${product.id} | ${markdownText(posName)} | ${pricesText(product.prices)} | ${why} | ${onePiece} | ${wholePack} | ${perUnit(readings?.usual, count.kind)} |`
    })
  return `| Id | Name in the POS (shown for now) | Price in each branch (SAR) | Why it is asked | If the price is for one piece, the site shows | If it is for the whole pack | Usual price for that size |
| --- | --- | --- | --- | --- | --- | --- |
${rows.join('\n')}`
}

writeFileSync(
  projectFile('price-check.md'),
  `# Prices to check (branch data of 29 Nov 2026)

All prices are from the branch files in \`data-source/branches/\` and already include 15% VAT.

## 1. Carton counts to decide: ${asked.length} products (${askedImportant.length} important, ${askedOptional.length} optional)

The POS often puts the carton count before the size: "بيبسي علب 24 * 320 مل" at 2.50 SAR is one can from a carton of 24. The rule in \`scripts/lib/cartonCounts.js\` dropped the count from ${stripped} names and kept it in ${kept} (cartons and packs that are pickup only stay as they were).

These keep the count for now, with the POS name. Either the price looks like the whole pack (at least ${FAR} times the usual price of products of that size in the category; with a count of 12 or more the product is pickup only until the family answers), or it is a small pack (5 or fewer) whose price does not tell. For each one: is the price for one piece, or for the whole pack? Ahmed adds the id to "onePiece" or "wholePack" in \`data/checked-carton-counts.json\` and runs \`npm run products\`.

### Important: ${askedImportant.length}

The price looks like the whole pack, or leans to one piece while the name shows the count. A wrong name here can mislead a customer.

${countTable(askedImportant)}

### Optional: ${askedOptional.length}

Small packs the price cannot decide. Keeping the count is the safe default, so these can wait.

${countTable(askedOptional)}

## 2. Hidden until the family checks them: ${flaggedIds.size} products

These products are not on the site. When the family confirms a price, Ahmed adds the id to \`data/checked-prices.json\` (or corrects it in the POS) and runs \`npm run products\`.

### Same name, clearly different prices in one branch: ${flags.sameNameDifferentPrices.length}

Two or more products with the same name (without the carton count) in one branch, one at least 1.5 times the price of the other. Probably one product entered twice.

${hiddenTable(flags.sameNameDifferentPrices)}

### Very different prices between branches: ${flags.branchPriceGaps.length}

The same product costs three times as much or more in one branch as in another.

${hiddenTable(flags.branchPriceGaps)}

### Very high prices: ${flags.veryHighPrices.length}

At least ${100} SAR, and ten times or more the usual price of products with the same first word in the same category.

${hiddenTable(flags.veryHighPrices)}
`,
)

// What happened, for the person running the build.
const photosForGoneProducts = credits.filter(
  (credit) => !merged.some(({ item }) => item.id === credit.productId),
).length
const photosForOtherProducts = credits.filter((credit) => {
  const entry = byId.get(credit.productId)
  return entry && nameKey(entry.posName) !== nameKey(credit.productName)
}).length
const missingFeatured = featuredIds.filter(
  (id) => !featured.some((product) => product.id === id),
)
console.log(`Products on the site: ${products.length}`)
console.log('Per branch:', countPerBranch(products))
console.log(
  `Left out: ${merged.length - candidates.length} Nafhat Bun or not products, ${
    candidates.filter((product) => hiddenByHand.has(product.id)).length
  } hidden by hand, ${flaggedIds.size} flagged by the price checks`,
)
console.log(
  `Catch-all category "${categoryName[CATCH_ALL]}": ${
    products.filter((product) => product.category === CATCH_ALL).length
  }`,
)
console.log(
  `Carton counts: ${stripped} names without the count, ${kept} with it, ${asked.length} for the family (${askedImportant.length} important, ${askedOptional.length} optional). Why:`,
  countReasons,
)
console.log(
  `Pickup only because the price is for the whole carton: ${
    products.filter(
      (product) => wholeCartonIds.has(product.id) && product.pickupOnly,
    ).length
  }`,
)
const pickupOnlyProducts = products.filter((product) => product.pickupOnly)
console.log(
  `Pickup only: ${pickupOnlyProducts.length}. Per branch:`,
  countPerBranch(pickupOnlyProducts),
)
console.log(`Moved into Attara: ${moved.length}`)
console.log(
  `Photos: ${products.filter((item) => item.image).length} shown, ${photosForGoneProducts} for products no branch shows, ${photosForOtherProducts} for an id that is now another product`,
)
console.log(
  `Featured: ${featured.length}. Per branch:`,
  countPerBranch(featured),
  `Not on the site: ${missingFeatured.join(', ') || 'none'}`,
)
console.log(
  `price-check.md: ${asked.length} carton counts to decide, ${flaggedIds.size} hidden`,
)
