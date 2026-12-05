import { useEffect, useMemo, useState } from 'react'
import { listProductSettings, loadProducts } from '../lib/backend/admin.js'
import {
  applyProductSettings,
  productSettingsFromSettings,
} from '../lib/productSettings.js'

// The products of the site's files for the panel (every category, loaded together the first time
// and then kept), with what the staff decided about products applied as the shop applies it:
//   products     what customers can see: the pickers suggest only these (no product a branch
//                hid, no price still waiting for the review)
//   allProducts  every product in the files, review questions and hidden ones too
//   byCode       finds any product by its POS code, hidden or not (names of chosen products)
// status is 'loading', 'ready' or 'failed'; retry() tries again after a failure. When the
// database does not answer about the decisions, nothing is hidden by them.
export function useCatalog() {
  const [state, setState] = useState({
    status: 'loading',
    allProducts: [],
    settings: productSettingsFromSettings(null),
  })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let isCurrent = true
    Promise.all([loadProducts(), listProductSettings().catch(() => null)])
      .then(([allProducts, saved]) => {
        if (!isCurrent) return
        setState({
          status: 'ready',
          allProducts,
          settings: productSettingsFromSettings(saved),
        })
      })
      .catch(() => {
        if (isCurrent) {
          setState({
            status: 'failed',
            allProducts: [],
            settings: productSettingsFromSettings(null),
          })
        }
      })
    return () => {
      isCurrent = false
    }
  }, [attempt])

  // Made again only when the products change, not on every render.
  const products = useMemo(
    () => applyProductSettings(state.allProducts, state.settings),
    [state.allProducts, state.settings],
  )
  const byCode = useMemo(
    () => new Map(state.allProducts.map((product) => [product.id, product])),
    [state.allProducts],
  )

  return {
    ...state,
    products,
    byCode,
    retry() {
      setState((current) => ({
        ...current,
        status: 'loading',
        allProducts: [],
      }))
      setAttempt((current) => current + 1)
    },
  }
}
