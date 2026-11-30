// Turns the branch item files in data-source/branches/ (one per branch, from the POS stock
// reports) into the files the site loads from public/data/:
//   public/data/catalog.json              the categories with their counts per branch, and the
//                                         featured products
//   public/data/products/<category>.json  the products of one category, featured ones first
// Each product appears once, with its price in every branch that has it in stock:
//   { id, name, category, unit, prices: { 'kilo-14': 16.5, 'al-harazat': 17 } }
// The prices already include 15% VAT, exactly as in the files: nothing is added.
// A product with a photo (listed in public/data/photo-credits.json) gets its path as "image".
// The carton counts the POS puts in many names ("مياه 24 * 330 مل" for one bottle) stay or go as a
// rule learned from the website names of 22 Nov says (scripts/lib/cartonCounts.js); a name with
// the word كرتون always keeps it. Cartons and packs are marked "pickupOnly": the branches do not
// deliver them (scripts/lib/pickupOnly.js, corrected by data/pickup-only.json).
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
  matchesWebsiteName,
  mergeBranches,
  nameKey,
  unitKey,
} from './lib/branchItems.js'
import {
  checkCountRule,
  countFeatures,
  countLabel,
  decideCount,
  learnCountRule,
  readCount,
  readings,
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
// The family's answers about carton counts: { onePiece: [ids], wholePack: [ids] }.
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
    name: displayName(item.name, websiteNames[item.id]),
    posName: item.name,
    category: chooseCategory(item, { attaraIds, rules }),
    unit: unitKey(item.unit),
    prices,
  }))

// Carton counts. The 22 Nov names that drop or keep the leading count of their POS name are the
// examples. The rule is first checked on a fifth of them it has not learned from (the codes that
// end in 0 or 5): if it agrees less than 97% of the time, the build stops instead of guessing.
const MIN_AGREEMENT = 0.97
const usual = usualPrices(candidates)
const countExamples = candidates.flatMap((product) => {
  const label = countLabel(product.posName, websiteNames[product.id])
  return label
    ? [{ id: product.id, label, features: countFeatures(product, usual) }]
    : []
})
const countCheck = checkCountRule(countExamples, (id) => /[05]$/.test(id))
if (countCheck.agreement < MIN_AGREEMENT) {
  throw new Error(
    `The carton count rule agrees only ${(countCheck.agreement * 100).toFixed(1)}% with the 22 Nov names it has not seen`,
  )
}
const countRule = learnCountRule(countExamples)
// The other names with a count: the family's answer, else the rule; null when it is not sure.
const countDecisions = { strip: 0, keep: 0 }
const undecidedIds = new Set()
for (const product of candidates) {
  if (!readCount(product.posName)) continue
  // A carton keeps its count: "اندومي ... كرتون صغير 40*70 جم" is 40 packs for one price.
  if (hasCartonWord(product.posName)) {
    product.name = cleanName(product.posName)
    continue
  }
  if (matchesWebsiteName(product.posName, websiteNames[product.id])) continue
  let decision = decideCount(countRule(countFeatures(product, usual)))
  if (countAnswers.onePiece.includes(product.id)) decision = 'strip'
  if (countAnswers.wholePack.includes(product.id)) decision = 'keep'
  if (decision === 'strip') product.name = stripCount(product.posName)
  if (decision === null) undecidedIds.add(product.id)
  else countDecisions[decision] += 1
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
    ...(isPickupOnly({ ...product, posName }, pickupOverrides) && {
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

// The carton counts the rule is not sure about, for products on the site.
const undecided = products.filter((product) => undecidedIds.has(product.id))
function perUnit(price, kind) {
  if (price === null || kind === 'none') return ''
  const shown = kind === 'piece' ? price : price * 100
  const amount = shown < 0.1 ? shown.toPrecision(2) : shown.toFixed(2)
  const unit = { g: '100 g', ml: '100 ml', piece: 'piece' }[kind]
  return `${amount} SAR per ${unit}`
}
function countTable(list) {
  const rows = list
    .map((product) => ({ product, ...byId.get(product.id) }))
    .sort((a, b) => a.product.name.localeCompare(b.product.name, 'ar'))
    .map(({ product, posName }) => {
      const {
        count,
        forOne,
        forWhole,
        usual: usualPrice,
      } = readings({ ...product, posName }, usual)
      const onePiece = [
        `"${markdownText(stripCount(posName))}"`,
        perUnit(forOne, count.kind),
      ]
        .filter(Boolean)
        .join(': ')
      const wholePack = [
        `pack of ${count.count}`,
        perUnit(forWhole, count.kind),
      ]
        .filter(Boolean)
        .join(': ')
      return `| ${product.id} | ${markdownText(posName)} | ${pricesText(product.prices)} | ${onePiece} | ${wholePack} | ${usualPrice === undefined ? '' : perUnit(usualPrice, count.kind)} |`
    })
  return `| Id | Name in the POS | Price in each branch (SAR) | If the price is for one piece, the site shows | If it is for the whole pack | Usual price in the category |
| --- | --- | --- | --- | --- | --- |
${rows.join('\n')}`
}
const agreementText = `${(countCheck.agreement * 100).toFixed(1)}%`

writeFileSync(
  projectFile('price-check.md'),
  `# Prices to check (branch data of 29 Nov 2026)

All prices are from the branch files in \`data-source/branches/\` and already include 15% VAT.

## 1. Carton counts to decide: ${undecided.length} products

The POS often puts the carton count before the size: "مياه 24 * 330 مل" is one bottle from a carton of 24. For the names the website of 22 Nov did not have, a rule learned from the ${countExamples.length} names it did have decides whether the leading count leaves the name. On ${countCheck.heldOut} of those names it had not learned from, it decided ${countCheck.decided} and agreed with the 22 Nov website on ${agreementText} of them. It dropped the count from ${countDecisions.strip} new names and kept it in ${countDecisions.keep}.

It was not sure about these. They are on the site with the POS name. For each one: is the price for one piece, or for the whole pack? Ahmed adds the id to "onePiece" or "wholePack" in \`data/checked-carton-counts.json\` and runs \`npm run products\`.

${countTable(undecided)}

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
  `Website names of 22 Nov used: ${
    products.filter((product) => {
      const { posName } = byId.get(product.id)
      return (
        matchesWebsiteName(posName, websiteNames[product.id]) &&
        product.name !== cleanName(posName)
      )
    }).length
  }`,
)
console.log(
  `Carton counts: the rule decides ${countCheck.decided} of ${countCheck.heldOut} held-out 22 Nov names and agrees with ${agreementText} of them; new names: ${countDecisions.strip} without the count, ${countDecisions.keep} with it, ${undecided.length} for the family`,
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
  `price-check.md: ${undecided.length} carton counts to decide, ${flaggedIds.size} hidden`,
)
