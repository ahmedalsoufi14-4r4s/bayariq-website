import { useEffect } from 'react'
import { useProducts } from './ProductsContext.js'

// Loads the categories of a list of saved products (the cart, the favorites), each only once,
// so they show today's prices (see getCartLines in src/lib/cart.js). When loading fails, the
// saved prices stay. The ids are joined into one text, so the effect runs again only when a
// new category joins the list.
export function useLoadCategories(categoryIds) {
  const { loadCategory } = useProducts()
  const key = [...new Set(categoryIds)].sort().join(' ')

  useEffect(() => {
    for (const id of key.split(' ')) {
      if (id !== '') loadCategory(id).catch(() => {})
    }
  }, [key, loadCategory])
}
