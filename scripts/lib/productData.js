// The product data as the database keeps it, shared by `npm run products` (which writes the
// site's files), `npm run sync-products` (which uploads the same data to Supabase) and the build
// (which stops when the two differ). It does not care where the products came from (the stock
// reports now, the DataSpace API later).
import { createHash } from 'node:crypto'

// Plain comparison, not localeCompare, so every computer sorts the same way.
function byText(a, b) {
  return a < b ? -1 : a > b ? 1 : 0
}

// One row per product, keyed by its POS code, in the shape of the database's "products" and
// "product_prices" tables. The site's id is the POS code (only when the POS reuses a code for two
// products is the second one "code-2"). Sorted, with the branch prices in a fixed order, so the
// same products always give the same rows.
export function toSyncRows(products) {
  return products
    .map((product) => ({
      posCode: product.id,
      name: product.name,
      category: product.category,
      unit: product.unit,
      pickupOnly: product.pickupOnly === true,
      // Waits for the panel's review (a flagged price, an important carton count): the database
      // does not sell it until an owner answers.
      needsReview: product.review?.hideUntilAnswered === true,
      // Pickup only just because of a kept carton count: the answer "one piece" lifts it.
      pickupFromCount: product.review?.pickupFromCount === true,
      prices: Object.fromEntries(
        Object.entries(product.prices).sort(([a], [b]) => byText(a, b)),
      ),
    }))
    .sort((a, b) => byText(a.posCode, b.posCode))
}

// A fingerprint of the products (SHA-256 of their rows): it changes when any name, unit, category,
// pickup-only mark, review mark or branch price changes, and only then. Photos and featured marks are not part
// of it, because the database does not need them to price an order.
export function hashProducts(products) {
  return createHash('sha256')
    .update(JSON.stringify(toSyncRows(products)))
    .digest('hex')
}

// The short form of the hash, used as the data's version: "3f9a0c21b7d4".
export function shortVersion(hash) {
  return hash.slice(0, 12)
}

// Every product in the site's files (public/data/), each once. readJson reads a project file.
export function readSiteProducts(readJson) {
  const catalog = readJson('public/data/catalog.json')
  return catalog.categories.flatMap((category) =>
    readJson(`public/data/${category.dataFile}`),
  )
}
