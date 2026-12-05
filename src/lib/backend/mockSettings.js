// The branch settings of the in-memory backend (mock.js for the shop, adminMock.js for the panel),
// kept in localStorage like the orders (mockOrders.js), so a test can save them in the panel and
// see the shop follow them in another tab, as with the real database. Only the Playwright build
// uses this. (Like the orders key, these few lines still sit in the real build's shared file,
// because the shop's and the panel's backends both import this module; no page of the real build
// calls them.) Saved settings: { 'al-mahamid': { delivers, hours, zones, … }, … }, in the shape of
// src/lib/branchSettings.js.

export const MOCK_SETTINGS_KEY = 'bayariq-mock-settings'

export function readMockSettings() {
  try {
    const settings = JSON.parse(localStorage.getItem(MOCK_SETTINGS_KEY))
    return settings && typeof settings === 'object' ? settings : {}
  } catch {
    return {}
  }
}

export function saveMockSettings(settings) {
  localStorage.setItem(MOCK_SETTINGS_KEY, JSON.stringify(settings))
}

// The offers and the featured lists the panel saved (Stage D), kept the same way.
//   offers:   [{ id, titleAr, …, items: ['code'], itemCategories: { code: 'dairy' } }], in the
//             shape of src/lib/offerSettings.js plus the category of each product, which the real
//             database looks up itself; null while no offer was ever saved
//   featured: { 'al-mahamid': [{ id, category }], … }, a branch with no choice is not in it
export const MOCK_OFFERS_KEY = 'bayariq-mock-offers'
export const MOCK_FEATURED_KEY = 'bayariq-mock-featured'

function readJson(key) {
  try {
    return JSON.parse(localStorage.getItem(key))
  } catch {
    return null
  }
}

export function readMockOffers() {
  const offers = readJson(MOCK_OFFERS_KEY)
  return Array.isArray(offers) ? offers : null
}

export function saveMockOffers(offers) {
  localStorage.setItem(MOCK_OFFERS_KEY, JSON.stringify(offers))
}

// The pictures of offers the panel uploaded: { 'kilo-14/<id>.webp': 'data:image/webp;base64,…' },
// so the shop's mock can show them (the real shop reads them from the storage bucket).
export const MOCK_IMAGES_KEY = 'bayariq-mock-images'

export function readMockImages() {
  const images = readJson(MOCK_IMAGES_KEY)
  return images && typeof images === 'object' && !Array.isArray(images)
    ? images
    : {}
}

export function saveMockImage(path, dataUrl) {
  localStorage.setItem(
    MOCK_IMAGES_KEY,
    JSON.stringify({ ...readMockImages(), [path]: dataUrl }),
  )
}

export function readMockFeatured() {
  const featured = readJson(MOCK_FEATURED_KEY)
  return featured && typeof featured === 'object' && !Array.isArray(featured)
    ? featured
    : null
}

export function saveMockFeatured(featured) {
  localStorage.setItem(MOCK_FEATURED_KEY, JSON.stringify(featured))
}

// What the panel decided about products (Stage E), kept the same way.
//   hidden:  { 'al-mahamid': ['1030757', …] }  the products a branch does not show
//   reviews: { '1030757': { kind, decision, name, carton } }  an owner's answers (the shop only
//            reads decision and name, like get_public_settings)
export const MOCK_HIDDEN_KEY = 'bayariq-mock-hidden'
export const MOCK_REVIEWS_KEY = 'bayariq-mock-reviews'

function readObject(key) {
  const value = readJson(key)
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value
    : null
}

export function readMockHidden() {
  return readObject(MOCK_HIDDEN_KEY)
}

export function saveMockHidden(hidden) {
  localStorage.setItem(MOCK_HIDDEN_KEY, JSON.stringify(hidden))
}

export function readMockReviews() {
  return readObject(MOCK_REVIEWS_KEY)
}

export function saveMockReviews(reviews) {
  localStorage.setItem(MOCK_REVIEWS_KEY, JSON.stringify(reviews))
}
