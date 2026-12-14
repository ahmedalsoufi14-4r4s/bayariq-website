// Writes the product files the site loads from public/data/:
//   public/data/catalog.json              the categories with their counts per branch, the
//                                         featured products, and where the data came from
//   public/data/products/<category>.json  the products of one category, featured ones first
// The products come from the source named in data/product-source.json: "folder" is the folder in
// scripts/sources/ whose build.js gives the list (buildProducts()), and "source" is the name
// saved with the data, here and in the database. Today that is the POS stock reports
// (scripts/sources/stock-report/); later the DataSpace API takes its place (see "Product data
// source" in CLAUDE.md). Nothing below depends on which source it is.
// The data's fingerprint (dataHash, scripts/lib/productData.js) goes into catalog.json, so the
// build and `npm run sync-products` can tell whether the database holds these same products.
// Run it with `npm run products` after changing anything in data-source/, data/ or
// src/data/categories.json.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { hashProducts, shortVersion } from './lib/productData.js'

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

const { source, folder } = readJson('data/product-source.json')
// await: a source may have to ask over the network (the DataSpace API); for the stock reports it
// changes nothing. The source sets SOURCE_DATE while it builds, so it is read afterwards.
const productSource = await import(`./sources/${folder}/build.js`)
const sourceProducts = await productSource.buildProducts()
const SOURCE_DATE = productSource.SOURCE_DATE

const categories = readJson('src/data/categories.json')
const featuredIds = readJson('data/featured-products.json')
const branchIds = readJson('src/data/store.json').branches.map(
  (branch) => branch.id,
)

// Each product with its keys always in the same order, so the files only change when the data
// does: { id, posCode?, name, category, unit, prices, featured?, pickupOnly?, image?, review? }.
// A product with `review` has a question for the control panel's price review (see the source's
// build.js). With `hideUntilAnswered` (a flagged price) it is hidden on the site until an owner
// answers, so it is not counted and never featured; the others (the carton counts) stay on the
// site with their default.
const products = sourceProducts.map((product) => ({
  id: product.id,
  ...(product.posCode && { posCode: product.posCode }),
  name: product.name,
  category: product.category,
  unit: product.unit,
  prices: product.prices,
  ...(featuredIds.includes(product.id) && { featured: true }),
  ...(product.pickupOnly && { pickupOnly: true }),
  ...(product.image && { image: product.image }),
  ...(product.review && { review: product.review }),
}))
const isUnderReview = (product) => product.review?.hideUntilAnswered === true

// Checks every source must pass: each id once, every category known, prices only for our
// branches.
const ids = new Set(products.map((product) => product.id))
if (ids.size !== products.length) {
  throw new Error('The source gave the same product id twice')
}
const categoryIds = new Set(categories.map((category) => category.id))
const unknownCategories = products.filter(
  (product) => !categoryIds.has(product.category),
)
if (unknownCategories.length > 0) {
  throw new Error(
    `Products in a category that is not in categories.json: ${unknownCategories
      .slice(0, 5)
      .map((product) => `${product.id} (${product.category})`)
      .join(', ')}`,
  )
}
const unknownBranches = products.filter((product) =>
  Object.keys(product.prices).some((branchId) => !branchIds.includes(branchId)),
)
if (unknownBranches.length > 0) {
  throw new Error(
    `Prices for a branch that is not in store.json: ${unknownBranches[0].id}`,
  )
}

// Featured products in the order of data/featured-products.json. They are for every customer, so
// none may be pickup only.
const featured = featuredIds
  .map((id) => products.find((product) => product.id === id))
  .filter((product) => product && !isUnderReview(product))
const pickupOnlyFeatured = featured.filter((product) => product.pickupOnly)
if (pickupOnlyFeatured.length > 0) {
  throw new Error(
    `Featured products that are pickup only: ${pickupOnlyFeatured.map((product) => product.id).join(', ')}`,
  )
}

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
  const all = products.filter((item) => item.category === category.id)
  const inCategory = all.filter((item) => !isUnderReview(item))
  const dataFile = `products/${category.id}.json`
  writeJson(`public/data/${dataFile}`, [
    ...featured.filter((item) => item.category === category.id),
    ...inCategory.filter((item) => !item.featured),
    ...all.filter(isUnderReview),
  ])
  return {
    id: category.id,
    name: { ar: category.name_ar, en: category.name_en },
    count: inCategory.length,
    counts: countPerBranch(inCategory),
    dataFile,
  }
})

// The codes of the products with a review question, for the panel's counter (not part of the hash:
// the database does not need it).
writeJson('public/data/review.json', {
  ids: products
    .filter((product) => product.review)
    .map((product) => product.id)
    .sort(),
})

const dataHash = hashProducts(products)
writeJson('public/data/catalog.json', {
  updatedAt: SOURCE_DATE,
  source,
  sourceVersion: shortVersion(dataHash),
  dataHash,
  currency: 'SAR',
  vatIncluded: true,
  vatRate: 0.15,
  productCount: products.length,
  counts: countPerBranch(products.filter((item) => !isUnderReview(item))),
  categories: catalogCategories,
  featured,
})

const missingFeatured = featuredIds.filter(
  (id) => !featured.some((product) => product.id === id),
)
console.log(
  `Featured: ${featured.length}. Per branch:`,
  countPerBranch(featured),
  `Not on the site: ${missingFeatured.join(', ') || 'none'}`,
)
console.log(
  `Source ${source}, version ${shortVersion(dataHash)}. Upload it with \`npm run sync-products\`.`,
)
