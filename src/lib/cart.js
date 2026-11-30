import { forBranch } from './branchProducts.js'

// The cart items are a list of { product, quantity }, in the order the products were added.
// Each keeps a copy of its product, because the product files are loaded one category at a time
// and the cart must show right away when the visitor comes back.
// Every function returns a new list instead of changing the old one,
// because React only notices a change when it gets a new list.

// The parts of a product that the cart, the favorites and the order message need: with its
// price in every branch, so the cart can follow a change of branch at once. The photo's path
// comes along when there is one, so the saved list shows it before its category loads, and
// pickupOnly for cartons and packs, which the branches do not deliver.
export function copyProduct({
  id,
  name,
  category,
  price,
  unit,
  prices,
  image,
  pickupOnly,
}) {
  return {
    id,
    name,
    category,
    price,
    unit,
    ...(prices && { prices }),
    ...(image && { image }),
    ...(pickupOnly && { pickupOnly }),
  }
}

export function getQuantity(items, productId) {
  return items.find((item) => item.product.id === productId)?.quantity ?? 0
}

// Adds one of a product, or `amount` of it (the product page can add several at once).
export function addItem(items, product, amount = 1) {
  const quantity = getQuantity(items, product.id)
  return quantity > 0
    ? setQuantity(items, product.id, quantity + amount)
    : [...items, { product: copyProduct(product), quantity: amount }]
}

// Adds the items of another list (the last order sent) to the cart: their quantities are added
// to the ones already in it, and new products go at the end.
export function mergeItems(items, moreItems) {
  return moreItems.reduce(
    (merged, { product, quantity }) => addItem(merged, product, quantity),
    items,
  )
}

// A quantity of 0 or less removes the product.
export function setQuantity(items, productId, quantity) {
  if (quantity <= 0) return removeItem(items, productId)
  return items.map((item) =>
    item.product.id === productId ? { ...item, quantity } : item,
  )
}

export function removeItem(items, productId) {
  return items.filter((item) => item.product.id !== productId)
}

// The cart as it shows for the chosen branch: { product, quantity, isAvailable } per item.
// Once a product's category has loaded, its saved copy is replaced by the product of today, and
// a product that no branch sells any more is left out. A product the chosen branch sells gets
// that branch's price; one it does not sell keeps its line with isAvailable: false, so the cart
// can flag it and offer to remove it.
// byCategory is { dairy: [products], ... } with every branch's prices, only the categories
// loaded so far; branchId is the chosen branch, or null before one is chosen.
export function getCartLines(items, byCategory, branchId = null) {
  return items.flatMap(({ product, quantity }) => {
    const loaded = byCategory[product.category]
    const current = loaded
      ? loaded.find((item) => item.id === product.id)
      : product
    if (!current) return []
    // A copy saved before the branch prices only has its own price.
    if (!current.prices)
      return [{ product: current, quantity, isAvailable: true }]
    const [inBranch] = forBranch([current], branchId)
    return inBranch
      ? [{ product: inBranch, quantity, isAvailable: true }]
      : [{ product: current, quantity, isAvailable: false }]
  })
}

// The lines the chosen branch can sell: the ones that count in the total and the order.
export function getAvailableLines(lines) {
  return lines.filter((line) => line.isAvailable !== false)
}

export function getItemCount(lines) {
  return lines.reduce((sum, line) => sum + line.quantity, 0)
}

// Adds up the products that have a price. Rounding to 2 decimals removes
// floating point leftovers such as 107.85000000000001.
export function getEstimatedTotal(lines) {
  const total = lines.reduce(
    (sum, { product, quantity }) =>
      product.price === null ? sum : sum + product.price * quantity,
    0,
  )
  return Math.round(total * 100) / 100
}
