// The pages of the site and their addresses. The site uses "hash" addresses, like
// https://…/bayariq-website/#/category/dairy. Everything after the # stays in the browser, so
// GitHub Pages always serves the same index.html, and the browser's back button still works.
// A part that starts with ":" is filled in by the address: "/category/:id" matches
// "/category/dairy" with { id: 'dairy' }.
export const ROUTES = [
  { name: 'home', pattern: '/' },
  { name: 'category', pattern: '/category/:id' },
  { name: 'search', pattern: '/search' },
  { name: 'product', pattern: '/product/:id' },
  { name: 'cart', pattern: '/cart' },
  { name: 'favorites', pattern: '/favorites' },
  { name: 'offer', pattern: '/offer/:id' },
  { name: 'branches', pattern: '/branches' },
  // The info pages: their texts are under "info" in ar.json and en.json.
  { name: 'delivery', pattern: '/delivery' },
  { name: 'returns', pattern: '/returns' },
  { name: 'privacy', pattern: '/privacy' },
  { name: 'contact', pattern: '/contact' },
  // An order's status, for the customer: #/track/MH-1024?k=<the order's token>.
  { name: 'track', pattern: '/track/:number' },
  // "طلباتي": the orders sent from this device (src/lib/myOrders.js).
  { name: 'myOrders', pattern: '/orders' },
]

// The names of the info pages, in the order the footer lists them.
export const INFO_PAGES = ['delivery', 'returns', 'privacy', 'contact']

function splitPath(path) {
  return path.split('/').filter((part) => part !== '')
}

// "#/search?q=milk" -> { path: '/search', query: { q: 'milk' } }. An empty hash is the home page.
export function parseHash(hash) {
  const address = hash.replace(/^#/, '')
  const [path, search = ''] = address.split('?')
  return {
    path: path === '' ? '/' : path,
    query: Object.fromEntries(new URLSearchParams(search)),
  }
}

// The route whose pattern fits the path, with the values of its ":" parts, or the "notFound"
// page. decodeURIComponent turns "%D8%AD" back into Arabic letters; it throws on a broken address,
// which is then not found either.
export function matchRoute(path, routes = ROUTES) {
  const parts = splitPath(path)
  for (const route of routes) {
    const patternParts = splitPath(route.pattern)
    if (patternParts.length !== parts.length) continue
    const params = {}
    try {
      const fits = patternParts.every((part, index) => {
        if (!part.startsWith(':')) return part === parts[index]
        params[part.slice(1)] = decodeURIComponent(parts[index])
        return true
      })
      if (fits) return { name: route.name, params }
    } catch {
      break
    }
  }
  return { name: 'notFound', params: {} }
}

// ("/search", { q: 'milk' }) -> "#/search?q=milk". Empty values are left out.
export function buildHash(path, query = {}) {
  const filled = Object.entries(query).filter(
    ([, value]) => value !== undefined && value !== null && value !== '',
  )
  const search = new URLSearchParams(filled).toString()
  return `#${path}${search === '' ? '' : `?${search}`}`
}

// The addresses of the pages the site links to most.
export function categoryHash(categoryId, query) {
  return buildHash(`/category/${encodeURIComponent(categoryId)}`, query)
}

// An offer's page: its products at their usual prices. The id is the offer's own.
export function offerHash(offer) {
  return buildHash(`/offer/${encodeURIComponent(offer.id)}`)
}

// The tracking page of an order. k is the order's own random token (track_order asks for it),
// so knowing an order number is not enough to follow someone else's order.
export function trackHash(number, token) {
  return buildHash(`/track/${encodeURIComponent(number)}`, { k: token })
}

export function searchHash(text) {
  return buildHash('/search', { q: text.trim() })
}

// A product address carries its category too, so the page knows which file to load for it.
// Without it (an address typed by hand), the page looks through the categories one by one.
export function productHash(product) {
  return buildHash(`/product/${encodeURIComponent(product.id)}`, {
    category: product.category,
  })
}
