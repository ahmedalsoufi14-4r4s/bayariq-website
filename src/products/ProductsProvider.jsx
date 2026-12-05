import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useBranchChoice } from '../branch/BranchChoiceContext.js'
import categories from '../data/categories.json'
import { forBranch } from '../lib/branchProducts.js'
import { chooseFeatured, featuredCategories } from '../lib/featured.js'
import { joinProducts, prepareProducts } from '../lib/productSearch.js'
import { usePublicFeatured } from '../settings/SettingsContext.js'
import { ProductsContext } from './ProductsContext.js'

// The product files in public/data/ (made by `npm run products`) are fetched when they are
// needed, so they are not part of the page's JavaScript.
async function fetchJson(file) {
  const response = await fetch(`${import.meta.env.BASE_URL}data/${file}`)
  if (!response.ok) throw new Error(`${file}: ${response.status}`)
  return response.json()
}

// { dairy: [products], ... } with each list turned into what the branch sells (forBranch).
function mapLists(byCategory, branchId) {
  return Object.fromEntries(
    Object.entries(byCategory).map(([id, list]) => [
      id,
      forBranch(list, branchId),
    ]),
  )
}

// Loads the products. The page starts with one small file, the catalog: how many products there
// are, and the featured ones. The others come one category at a time: when the visitor opens a
// category, and one after another for a search in all of them. Each file is loaded only once.
// The files hold every branch's prices. What the pages get (featured, byCategory, products) is
// only what the chosen branch sells, at its prices; switching branches needs no new download.
// The raw lists (every branch) are there too, for the cart and the product page.
// The featured products are the default list of the catalog, until the staff's list for the chosen
// branch (the panel's Featured screen) has loaded: its category files are fetched, and the home
// page switches to it (chooseFeatured).
function ProductsProvider({ children }) {
  const { choice } = useBranchChoice()
  const branchId = choice?.branchId ?? null
  const publicFeatured = usePublicFeatured()
  const customFeatured = useMemo(
    () => (branchId ? (publicFeatured[branchId] ?? []) : []),
    [publicFeatured, branchId],
  )
  const [catalog, setCatalog] = useState(null)
  const [status, setStatus] = useState('loading') // 'loading', 'ready' or 'failed'
  const [attempt, setAttempt] = useState(1)
  const [rawByCategory, setRawByCategory] = useState({})
  // Category id -> the promise of its products, so a second request waits for the first one.
  const requests = useRef({})

  // Runs again when retry() changes the attempt.
  useEffect(() => {
    let cancelled = false
    fetchJson('catalog.json')
      .then((data) => {
        if (cancelled) return
        setCatalog({ ...data, featured: prepareProducts(data.featured) })
        setStatus('ready')
      })
      .catch(() => {
        if (!cancelled) setStatus('failed')
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  function retry() {
    setStatus('loading')
    setAttempt(attempt + 1)
  }

  // Gives the products of one category, every branch. When it fails, the next call tries again.
  const loadCategory = useCallback((id) => {
    requests.current[id] ??= fetchJson(`products/${id}.json`)
      .then((list) => {
        const products = prepareProducts(list)
        setRawByCategory((current) => ({ ...current, [id]: products }))
        return products
      })
      .catch((error) => {
        delete requests.current[id]
        throw error
      })
    return requests.current[id]
  }, [])

  const defaultFeatured = useMemo(() => catalog?.featured ?? [], [catalog])

  // The categories of the staff's featured list are loaded as soon as it is known.
  const customCategories = featuredCategories(customFeatured).join(' ')
  useEffect(() => {
    for (const id of customCategories.split(' ')) {
      if (id !== '') loadCategory(id).catch(() => {})
    }
  }, [customCategories, loadCategory])

  const rawFeatured = useMemo(
    () => chooseFeatured(defaultFeatured, customFeatured, rawByCategory),
    [defaultFeatured, customFeatured, rawByCategory],
  )
  // useMemo keeps these lists until something new has loaded or the branch changes, instead of
  // making lists of thousands of products again on every render.
  const featured = useMemo(
    () => forBranch(rawFeatured, branchId),
    [rawFeatured, branchId],
  )
  const byCategory = useMemo(
    () => mapLists(rawByCategory, branchId),
    [rawByCategory, branchId],
  )
  const products = useMemo(
    () => joinProducts(featured, byCategory),
    [featured, byCategory],
  )
  const rawProducts = useMemo(
    () => joinProducts(rawFeatured, rawByCategory),
    [rawFeatured, rawByCategory],
  )

  // Loads the categories that are still missing, one after another, and gives every product the
  // chosen branch sells.
  const loadAll = useCallback(async () => {
    const all = {}
    for (const { id } of categories) all[id] = await loadCategory(id)
    return joinProducts(
      forBranch(rawFeatured, branchId),
      mapLists(all, branchId),
    )
  }, [loadCategory, rawFeatured, branchId])

  const value = {
    status,
    retry,
    branchId,
    // How many products each category has in the chosen branch: { dairy: 1096, ... }, empty
    // until the catalog loads. Without a branch, the products of every branch.
    categoryCounts: Object.fromEntries(
      (catalog?.categories ?? []).map(({ id, count, counts }) => [
        id,
        branchId ? (counts?.[branchId] ?? 0) : count,
      ]),
    ),
    featured,
    byCategory,
    products,
    rawByCategory,
    rawProducts,
    // One product (from the raw lists) as the chosen branch sells it, or null when it does not.
    inBranch: (product) => forBranch([product], branchId)[0] ?? null,
    loadCategory,
    loadAll,
    isComplete: categories.every(({ id }) => rawByCategory[id]),
  }

  return <ProductsContext value={value}>{children}</ProductsContext>
}

export default ProductsProvider
