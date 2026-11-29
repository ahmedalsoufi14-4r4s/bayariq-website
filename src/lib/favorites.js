import { copyProduct } from './cart.js'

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

// The favorites as they show: once a product's category has loaded, its saved copy is replaced
// by the product of today (with today's price), and a product that is gone is left out.
export function getFavoriteProducts(favorites, byCategory) {
  return favorites
    .map((product) => {
      const loaded = byCategory[product.category]
      return loaded ? loaded.find((item) => item.id === product.id) : product
    })
    .filter(Boolean)
}
