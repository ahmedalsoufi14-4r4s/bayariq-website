import { useEffect, useState } from 'react'
import { useProducts } from './ProductsContext.js'

// Every product, for the search page. The categories load one after another, and the products
// loaded so far show right away. isComplete turns true once every category is in.
export function useAllProducts() {
  const { products, isComplete, loadAll } = useProducts()
  const [hasFailed, setHasFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    loadAll().catch(() => {
      if (!cancelled) setHasFailed(true)
    })
    return () => {
      cancelled = true
    }
  }, [loadAll, attempt])

  return {
    products,
    isComplete,
    hasFailed: hasFailed && !isComplete,
    tryAgain() {
      setHasFailed(false)
      setAttempt((current) => current + 1)
    },
  }
}
