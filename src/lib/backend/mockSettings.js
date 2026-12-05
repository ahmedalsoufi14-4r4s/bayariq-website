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
