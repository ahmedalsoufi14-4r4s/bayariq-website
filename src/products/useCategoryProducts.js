import { useEffect, useState } from 'react'
import { useProducts } from './ProductsContext.js'

// The products of one category for its page, loaded when the page opens (only the first time).
// products is null while they load. When loading fails, hasFailed is true and tryAgain() loads
// them again.
export function useCategoryProducts(categoryId) {
  const { byCategory, loadCategory } = useProducts()
  const [failedId, setFailedId] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    loadCategory(categoryId).catch(() => {
      if (!cancelled) setFailedId(categoryId)
    })
    return () => {
      cancelled = true
    }
  }, [categoryId, loadCategory, attempt])

  const products = byCategory[categoryId] ?? null
  return {
    products,
    hasFailed: products === null && failedId === categoryId,
    tryAgain() {
      setFailedId(null)
      setAttempt((current) => current + 1)
    },
  }
}
