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

export function readMockFeatured() {
  const featured = readJson(MOCK_FEATURED_KEY)
  return featured && typeof featured === 'object' && !Array.isArray(featured)
    ? featured
    : null
}

export function saveMockFeatured(featured) {
  localStorage.setItem(MOCK_FEATURED_KEY, JSON.stringify(featured))
}
