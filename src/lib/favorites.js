import { copyProduct, getCartLines } from './cart.js'

// The favorites are a list of product copies, newest first, like the cart keeps its products
// (see cart.js): the page can show them before their category has loaded.

export function isFavorite(favorites, productId) {
  return favorites.some((product) => product.id === productId)
}

// Adds the product, or takes it out when it is there already. Gives a new list.
export function toggleFavorite(favorites, product) {
  return isFavorite(favorites, product.id)
    ? favorites.filter((item) => item.id !== product.id)
    : [copyProduct(product), ...favorites]
}

// The favorites as they show for the chosen branch, worked out like the cart's lines
// (getCartLines in cart.js): once a product's category has loaded, its saved copy is replaced by
// the product of today, and a product that is gone is left out. Gives { products, unavailable }:
// the favorites the branch sells (with its price), and the ones it does not sell.
export function getFavoriteProducts(favorites, byCategory, branchId = null) {
  const lines = getCartLines(
    favorites.map((product) => ({ product, quantity: 1 })),
    byCategory,
    branchId,
  )
  return {
    products: lines
      .filter((line) => line.isAvailable)
      .map((line) => line.product),
    unavailable: lines
      .filter((line) => !line.isAvailable)
      .map((line) => line.product),
  }
}
