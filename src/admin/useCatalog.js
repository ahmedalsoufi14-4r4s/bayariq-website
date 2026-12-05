import { useEffect, useMemo, useState } from 'react'
import { loadProducts } from '../lib/backend/admin.js'

// The products of the site's files for the panel's pickers (every category, loaded together the
// first time and then kept). status is 'loading', 'ready' or 'failed'; byCode finds a product
// by its POS code. retry() tries again after a failure.
export function useCatalog() {
  const [state, setState] = useState({ status: 'loading', products: [] })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let isCurrent = true
    loadProducts()
      .then((products) => {
        if (isCurrent) setState({ status: 'ready', products })
      })
      .catch(() => {
        if (isCurrent) setState({ status: 'failed', products: [] })
      })
    return () => {
      isCurrent = false
    }
  }, [attempt])

  // Made again only when the products change, not on every render.
  const byCode = useMemo(
    () => new Map(state.products.map((product) => [product.id, product])),
    [state.products],
  )

  return {
    ...state,
    byCode,
    retry() {
      setState({ status: 'loading', products: [] })
      setAttempt((current) => current + 1)
    },
  }
}
