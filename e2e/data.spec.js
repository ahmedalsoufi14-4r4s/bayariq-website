import { readdirSync, readFileSync, statSync } from 'node:fs'
import { forBranch } from '../src/lib/branchProducts.js'
import { catalog, categories, store, texts } from './helpers.js'
import { expect, test } from './test.js'

// Checks of the product files the site loads (public/data/, made by `npm run products` from the
// branch files in data-source/branches/). They read files only and open no page. The prices
// themselves are checked against the branch files in scripts/sources/stock-report/productFiles.test.js.

function readJson(path) {
  return JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url)))
}
function readText(path) {
  return readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
}

const hiddenByHand = Object.values(readJson('data/hidden-products.json')).flat()
const attaraIds = readJson('data/attara-moves.json')
const featuredIds = readJson('data/featured-products.json')
// Every product in every branch, as the files hold them.
const rawByCategory = Object.fromEntries(
  categories.map((category) => [
    category.id,
    readJson(`public/data/products/${category.id}.json`),
  ]),
)
const allProducts = Object.values(rawByCategory).flat()
// A flagged price is in the files but hidden on the site until an owner answers.
const isWaiting = (product) => product.review?.hideUntilAnswered === true
const onSite = allProducts.filter((product) => !isWaiting(product))
const idsOnSite = new Set(onSite.map((product) => product.id))
const priceCheck = readText('price-check.md')
// The ids in a part of price-check.md (its tables start every row with "| id |").
function idsIn(text) {
  return [...text.matchAll(/^\| (\d[\d-]*) \|/gm)].map((match) => match[1])
}
const [countPart, hiddenPart] = priceCheck.split('## 2.')

// Every file under a folder of the project, for searching them all.
function filesUnder(path) {
  const folder = new URL(`../${path}/`, import.meta.url)
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => `${entry.parentPath}/${entry.name}`)
}

test('the catalog and the category files agree with categories.json, for every branch', () => {
  expect(catalog.categories.map((category) => category.id)).toEqual(
    categories.map((category) => category.id),
  )
  for (const [index, category] of catalog.categories.entries()) {
    expect(category.name).toEqual({
      ar: categories[index].name_ar,
      en: categories[index].name_en,
    })
    const list = rawByCategory[category.id].filter(
      (product) => !isWaiting(product),
    )
    expect(list).toHaveLength(category.count)
    for (const branch of store.branches) {
      expect(
        forBranch(list, branch.id),
        `${category.id} ${branch.id}`,
      ).toHaveLength(category.counts[branch.id])
    }
  }
  expect(catalog.productCount).toBe(allProducts.length)
})

test('every product appears once, with a name, a price in at least one branch and a known unit', () => {
  expect(new Set(allProducts.map((product) => product.id)).size).toBe(
    allProducts.length,
  )
  const branchIds = new Set(store.branches.map((branch) => branch.id))
  const units = Object.keys(texts.ar.products.units)
  expect(Object.keys(texts.en.products.units)).toEqual(units)
  // One expect for all of them: an expect for each of 19,000 products takes minutes.
  const incomplete = allProducts.filter(
    (product) =>
      product.name.trim() === '' ||
      Object.keys(product.prices).length === 0 ||
      Object.entries(product.prices).some(
        ([branchId, price]) => !branchIds.has(branchId) || !(price > 0),
      ) ||
      !units.includes(product.unit),
  )
  expect(incomplete).toEqual([])
})

test('no single file is big: the 3 MB of products are never loaded at once', () => {
  const files = filesUnder('public/data')
  // One per category, the catalog, the photo credits and the list of review questions.
  expect(files).toHaveLength(categories.length + 3)
  for (const file of files) {
    expect(statSync(file).size, file).toBeLessThan(600 * 1024)
  }
  // The first file the page loads stays small.
  expect(
    statSync(new URL('../public/data/catalog.json', import.meta.url)).size,
  ).toBeLessThan(20 * 1024)
})

test('the products hidden by hand and the ones the price checks flagged are not on the site', () => {
  expect(hiddenByHand.filter((id) => idsOnSite.has(id))).toEqual([])
  const flagged = idsIn(hiddenPart)
  expect(flagged.length).toBeGreaterThan(50)
  expect(flagged.filter((id) => idsOnSite.has(id))).toEqual([])
  // The ones that are in the files carry the question the panel asks, so they are answered there.
  const inFiles = allProducts.filter(
    (product) => flagged.includes(product.id) && !idsOnSite.has(product.id),
  )
  expect(inFiles.length).toBeGreaterThan(50)
  for (const product of inFiles) {
    expect(product.review?.kind, product.id).toBe('price')
  }
})

test('price-check.md starts with the carton counts the family should check, all of them on the site', () => {
  expect(countPart).toContain('## 1. Carton counts to decide')
  const asked = idsIn(countPart)
  expect(asked.length).toBeGreaterThan(0)
  expect(asked.length).toBeLessThan(400)
  // None of them is hidden while it waits. The ones whose price leans to one piece show the name
  // without the count; the others keep the POS name and its count.
  const byId = new Map(allProducts.map((product) => [product.id, product]))
  for (const id of asked) {
    const { review, name } = byId.get(id)
    expect(idsOnSite.has(id), id).toBe(true)
    if (review.shownAs === 'onePiece')
      expect(name, id).toBe(review.onePieceName)
    else expect(name, id).toMatch(/\d\s*\*/)
  }
})

test('single pieces sold from a carton lose the carton count; the inner pack and cartons keep theirs', () => {
  const byId = new Map(allProducts.map((product) => [product.id, product]))
  const names = {
    1040157: 'بيبسي علب 320 /315 مل', // "24 * 320 /315 مل" at 2.50
    1040012: 'مياه صفاء مكة 600 مل', // "28 * 600 مل" at 1
    1040014: 'مياه صفاء مكة 5 لتر', // "4 * 5 لتر" at 4
    1030483: 'جبنة مثلثات البقرة الضاحكة 16قطع 240 جم', // "32 * 240 جم" at 9
    1032814: 'حليب لونا مكثف محلى 2 * 395 جم', // "24 * 2 * 395 جم"
    1080021: 'اندومي دجاج بلدي كرتون صغير 40*70 جم', // a carton, pickup only
  }
  for (const [id, name] of Object.entries(names)) {
    expect(byId.get(id)?.name, id).toBe(name)
  }
})

test('the 18 featured products are on the site, first in their categories, in two branches or more', () => {
  expect(featuredIds).toHaveLength(18)
  expect(catalog.featured.map((product) => product.id)).toEqual(featuredIds)
  // The replacements of the four that no branch has any more; the Indomie carton (pickup only)
  // became a single Indomie cup.
  for (const id of ['0032317', '1080100', '1091034', '1083146']) {
    expect(featuredIds).toContain(id)
  }
  for (const id of ['1030105', '1080350', '1090643', '1082785', '1080021']) {
    expect(featuredIds).not.toContain(id)
  }
  expect(catalog.featured.filter((product) => product.pickupOnly)).toEqual([])
  for (const category of categories) {
    const list = rawByCategory[category.id]
    const featured = catalog.featured.filter(
      (item) => item.category === category.id,
    )
    expect(list.slice(0, featured.length)).toEqual(featured)
    expect(list.slice(featured.length).some((item) => item.featured)).toBe(
      false,
    )
  }
})

test('the Attara moves are in the Attara category, without false matches, and listed in attara-moves.md', () => {
  const attara = rawByCategory.spices.filter((product) => !isWaiting(product))
  const moved = attara.filter((product) => attaraIds.includes(product.id))
  expect(moved.length).toBeGreaterThan(100)
  for (const product of moved) {
    expect(product.name, product.id).not.toMatch(
      /شامبو|صابون|ايس ?كريم|شوكولا|بسكويت|لوزين|كاكاو|نسكافيه|حلاوة|زبدة/,
    )
  }
  const list = readText('attara-moves.md')
  for (const product of moved) expect(list).toContain(`| ${product.id} | `)
})

test('Nafhat Bun is nowhere on the site: not in the data, the texts or the built files', () => {
  const files = [
    ...filesUnder('public/data'),
    ...filesUnder('src/data'),
    ...filesUnder('src/i18n'),
    // The build these browser checks run against (npm run build:e2e).
    ...filesUnder('dist-e2e').filter((file) =>
      /\.(html|js|json|css)$/.test(file),
    ),
  ]
  expect(files.length).toBeGreaterThan(categories.length * 2)
  for (const file of files) {
    expect(readFileSync(file, 'utf8'), file).not.toMatch(/نفحة بن|nafhat|"nb-/i)
  }
  // Its products are kept, but outside the deployed folder.
  expect(readJson('extras/nafhat-bun/nafhat-bun.json')).toHaveLength(2734)
})
