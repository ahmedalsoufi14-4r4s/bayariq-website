// The orders of the in-memory backend (mock.js for the shop, adminMock.js for the panel), kept
// in localStorage so a test can place an order on the shop and watch it arrive in the panel in
// another tab, as with the real database. Only the Playwright build uses this. (These few lines
// still sit unused in the real build's shared file, because both pages import this module; no
// page of the real build calls them. The mock backends themselves and their test logins are
// left out.)
// Each order has the shape the panel works with (see toOrder in adminSupabase.js), with its
// items and history inside.

export const MOCK_ORDERS_KEY = 'bayariq-mock-orders'

export function readMockOrders() {
  try {
    const orders = JSON.parse(localStorage.getItem(MOCK_ORDERS_KEY))
    return Array.isArray(orders) ? orders : []
  } catch {
    return []
  }
}

export function saveMockOrders(orders) {
  localStorage.setItem(MOCK_ORDERS_KEY, JSON.stringify(orders))
}
