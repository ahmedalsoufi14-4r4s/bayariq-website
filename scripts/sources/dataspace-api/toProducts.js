// The API's items (mapItems.js) as the products the site builds from (the same shape every source
// gives scripts/build-products.js, see docs/dataspace-api.md). Pure: toProducts.test.js.
//
// - id: the POS code, so every staff decision (hidden, featured, offers, reviews) still applies;
// - name: the Arabic name as the API gives it;
// - category: the mapping's category for the API's one; else the category the product has on the
//   site today (by POS code); else "other";
// - prices: with VAT, only the branches that have it in stock (quantity above 0) at a price above 0;
// - pickupOnly: cartons and packs (by unit or by the word كرتون in the name);
// - image: when the product has a photo today (public/data/photo-credits.json).
// An item with no Arabic name or with no branch selling it is left out.

const PICKUP_UNITS = new Set(['carton', 'pack', 'bale'])
// The word on its own: no letter right before or after it ("كرتوني", packed in a carton, is not it).
const CARTON_WORD = /(?<!\p{L})(كرتون|كرتونة|كرتونه)(?!\p{L})/u

export function looksLikeCarton(item) {
  return PICKUP_UNITS.has(item.unit) || CARTON_WORD.test(item.nameAr ?? '')
}

// The prices a customer sees: { branchId: price with VAT } for the branches that sell it now.
export function shownPrices(item) {
  const prices = {}
  for (const [branchId, branch] of Object.entries(item.branches)) {
    if (branch.priceWithVat > 0 && branch.quantity > 0) {
      prices[branchId] = branch.priceWithVat
    }
  }
  return prices
}

// items: from mapItems. current: Map of POS code → today's product ({ category }). photoIds: Set
// of product ids with a photo. mapping: mapping.js.
export function toProducts(items, { current, photoIds, mapping }) {
  const products = []
  for (const item of items) {
    const prices = shownPrices(item)
    if (!item.nameAr || Object.keys(prices).length === 0) continue
    const category =
      mapping.categories[item.categoryRaw] ??
      current.get(item.posCode)?.category ??
      'other'
    products.push({
      id: item.posCode,
      name: item.nameAr,
      category,
      unit: item.unit,
      prices,
      ...(looksLikeCarton(item) && { pickupOnly: true }),
      ...(photoIds.has(item.posCode) && {
        image: `images/products/${item.posCode}.webp`,
      }),
    })
  }
  return products
}
