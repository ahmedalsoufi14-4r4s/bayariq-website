// Turns the branch item files in data-source/branches/ (one per branch, from the POS stock
// reports) into the files the site loads from public/data/:
//   public/data/catalog.json              the categories with their counts per branch, and the
//                                         featured products
//   public/data/products/<category>.json  the products of one category, featured ones first
// Each product appears once, with its price in every branch that has it in stock:
//   { id, name, category, unit, prices: { 'kilo-14': 16.5, 'al-harazat': 17 } }
// The prices already include 15% VAT, exactly as in the files: nothing is added.
// A product with a photo (listed in public/data/photo-credits.json) gets its path as "image".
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
  findBranchPriceGaps,
  findPackPrices,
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
    ...(hasPhoto({ ...product, posName }) && {
      image: `images/products/${product.id}.webp`,
    }),
  }))

// Featured products in the order of data/featured-products.json.
const featured = featuredIds
  .map((id) => products.find((product) => product.id === id))
  .filter(Boolean)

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

const packRows = findPackPrices(products)
const SMALL_PACK = 12
function packTable(list) {
  const amount = (number) =>
    number < 0.1 ? number.toFixed(3) : number.toFixed(2)
  const rows = list
    .sort((a, b) => a.product.category.localeCompare(b.product.category))
    .map(
      ({ product, pack, usual, forAll }) =>
        `| ${product.id} | ${markdownText(product.name)} | ${categoryName[product.category]} | ${pricesText(product.prices)} | ${pack.count} | ${amount(forAll)} / ${pack.kind} | ${amount(usual)} / ${pack.kind} |`,
    )
  return `| Id | Name | Category | Price in each branch (SAR) | Pieces in the pack | Price if it is for the whole pack | Usual price |
| --- | --- | --- | --- | --- | --- | --- |
${rows.join('\n')}`
}
const smallPacks = packRows.filter((row) => row.pack.count <= SMALL_PACK)
const cartons = packRows.filter((row) => row.pack.count > SMALL_PACK)

writeFileSync(
  projectFile('price-check.md'),
  `# Prices to check (branch data of 29 Nov 2026)

All prices are from the branch files in \`data-source/branches/\` and already include 15% VAT.

## 1. Hidden until the family checks them: ${flaggedIds.size} products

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

## 2. Pack counts with a price that looks like one piece: ${packRows.length} products

Nothing here is hidden. The POS names often carry the shop's carton count ("6 * 1800 جم"), while the price is for one piece. Where the website name of 22 Nov had no carton count, the site already uses that name. For the others, either the price is for one piece (then the carton count should leave the name), or the price is wrong.

### Check these first: ${smallPacks.length} packs of 2 to ${SMALL_PACK} pieces

${packTable(smallPacks)}

### Cartons: ${cartons.length} products with more than ${SMALL_PACK} pieces

${packTable(cartons)}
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
    products.filter(
      (product) => product.name !== cleanName(byId.get(product.id).posName),
    ).length
  }`,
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
  `price-check.md: ${flaggedIds.size} hidden, ${smallPacks.length} small packs and ${cartons.length} cartons`,
)
