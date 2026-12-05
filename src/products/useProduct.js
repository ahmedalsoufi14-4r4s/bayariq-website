import { useEffect, useState } from 'react'
import categories from '../data/categories.json'
import { useProducts } from './ProductsContext.js'

// Finds one product for its page, in every branch (the page says when the chosen branch does
// not sell it). It looks among the products loaded so far, then in the category the address
// names (#/product/123?category=dairy), and then, for an address without it, in every category
// one after another until it turns up.
// status is 'ready', 'loading', 'missing' (no such product, or one the staff took off the site) or
// 'failed' (a file did not load).
export function useProduct(productId, categoryHint) {
  const { rawProducts: products, isComplete, loadCategory } = useProducts()
  const [failedId, setFailedId] = useState(null)
  // The product's file has loaded and has it, though the staff may have taken it off the site.
  const [seenId, setSeenId] = useState(null)
  const [attempt, setAttempt] = useState(0)
  const product = products.find((item) => item.id === productId) ?? null
  const isFound = product !== null

  useEffect(() => {
    if (isFound) return
    let cancelled = false
    // The named category first, then all the others.
    const ids = [
      ...categories.filter(({ id }) => id === categoryHint),
      ...categories.filter(({ id }) => id !== categoryHint),
    ].map(({ id }) => id)

    async function search() {
      try {
        for (const id of ids) {
          const list = await loadCategory(id)
          if (cancelled) return
          if (list.some((item) => item.id === productId)) {
            setSeenId(productId)
            return
          }
        }
      } catch {
        if (!cancelled) setFailedId(productId)
      }
    }
    search()
    return () => {
      cancelled = true
    }
  }, [productId, categoryHint, isFound, loadCategory, attempt])

  let status = 'loading'
  if (isFound) status = 'ready'
  else if (failedId === productId) status = 'failed'
  else if (isComplete || seenId === productId) status = 'missing'

  return {
    product,
    status,
    tryAgain() {
      setFailedId(null)
      setAttempt((current) => current + 1)
    },
  }
}
