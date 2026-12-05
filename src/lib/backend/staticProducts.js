// The products as the site's own files hold them (public/data/products/<category>.json, made by
// `npm run products`), for the panel: its pickers and the names it shows next to a POS code. Those
// files are exactly what `npm run sync-products` uploads to the database, so the codes match. They
// are one file per category: loaded together the first time they are needed, then kept.
import categories from '../../data/categories.json'
import { prepareProducts } from '../productSearch.js'

async function fetchCategory(id) {
  const response = await fetch(
    `${import.meta.env.BASE_URL}data/products/${id}.json`,
  )
  if (!response.ok) throw new Error(`${id}: ${response.status}`)
  return response.json()
}

let request = null

// Every product, each with its category, prices per branch (`prices`), `pickupOnly` and
// `searchText` (see prepareProducts). When a file does not load, the next call tries again.
export function loadProducts() {
  request ??= Promise.all(categories.map(({ id }) => fetchCategory(id)))
    .then((lists) => prepareProducts(lists.flat()))
    .catch((error) => {
      request = null
      throw error
    })
  return request
}

// The POS codes of the products that carry a review question (public/data/review.json, made with
// the product files), for the owners' counter. It is small, so the panel need not load every
// category just to count. Null when it does not load.
export async function loadReviewIds() {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}data/review.json`)
    if (!response.ok) return null
    const { ids } = await response.json()
    return Array.isArray(ids) ? ids : null
  } catch {
    return null
  }
}
