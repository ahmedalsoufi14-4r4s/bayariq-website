// The featured products of the home page. The build makes a default list (the products marked
// "featured" in the product data, in catalog.json). Staff can choose the list of a branch in the
// panel (Stage D); the database then gives, for that branch, [{ id, category }] in the order
// they chose. These two functions turn that into products. See docs/admin-plan.md.

// The category files a branch's chosen list needs, each once: ['dairy', 'oils'].
export function featuredCategories(custom) {
  return [...new Set(custom.map((item) => item.category))]
}

// The raw featured products (every branch's prices, see forBranch): the staff's list when there
// is one and every category file it needs has loaded, otherwise the default list. So the home
// page starts at once with the default list and switches when the chosen products are ready.
//   defaultList: catalog.json's featured products
//   custom:      [{ id, category }] for the chosen branch, or []
//   byCategory:  { dairy: [products], … } as loaded so far
// A code that is no longer in the files is skipped, and so is a pickup-only product (a carton or
// pack is never featured, whatever the database says). A list that comes out empty is not used.
export function chooseFeatured(defaultList, custom, byCategory) {
  if (custom.length === 0) return defaultList
  const isLoaded = custom.every((item) => byCategory[item.category])
  if (!isLoaded) return defaultList

  const chosen = custom.flatMap(({ id, category }) => {
    const product = byCategory[category].find((item) => item.id === id)
    return product && !product.pickupOnly ? [product] : []
  })
  return chosen.length > 0 ? chosen : defaultList
}

// The featured lists of get_public_settings(): { 'al-mahamid': [{ id, category }], … }, with what
// is not usable left out (a code that left the product data comes with no category). Anything
// that is not a list of branches gives {}: every branch then uses the default list.
export function featuredFromSettings(settings) {
  const lists = settings?.featured
  if (!lists || typeof lists !== 'object' || Array.isArray(lists)) return {}
  return Object.fromEntries(
    Object.entries(lists).map(([branchId, items]) => [
      branchId,
      Array.isArray(items)
        ? items.filter(
            (item) =>
              typeof item?.id === 'string' && typeof item.category === 'string',
          )
        : [],
    ]),
  )
}
