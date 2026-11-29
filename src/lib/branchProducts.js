// Every product carries its price in each branch that sells it (made by `npm run products` from
// the branch files): prices: { 'kilo-14': 16.5, 'al-harazat': 17 }. The prices already include
// 15% VAT. These functions turn the products into what one branch sells.

// The price of a product in a branch, or null when that branch does not sell it.
export function getBranchPrice(product, branchId) {
  return product.prices?.[branchId] ?? null
}

// The products as one branch sells them: only the ones it has, each with that branch's price as
// `price`. Without a branch (the visitor has not chosen one yet) every product shows, with its
// lowest price and priceVaries: true when the branches charge different prices, so the page can
// say "من 16.50 ر.س".
export function forBranch(products, branchId) {
  if (!branchId) {
    return products.map((product) => {
      const prices = Object.values(product.prices)
      const lowest = Math.min(...prices)
      return {
        ...product,
        price: lowest,
        priceVaries: prices.some((price) => price !== lowest),
      }
    })
  }
  return products.flatMap((product) => {
    const price = getBranchPrice(product, branchId)
    return price === null ? [] : [{ ...product, price }]
  })
}

// The branches that sell a product, in the order of `branches` (store.json), each with its price:
// [{ branch, price }]. The product page lists them when the chosen branch does not sell it.
export function getBranchesWith(product, branches) {
  return branches.flatMap((branch) => {
    const price = getBranchPrice(product, branch.id)
    return price === null ? [] : [{ branch, price }]
  })
}
