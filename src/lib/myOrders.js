// "طلباتي" (#/orders, MyOrdersPage.jsx): the customer's recent orders, kept on this device only
// (localStorage, no login). Each one keeps what its card and tracking link need: the number,
// the order's tracking token, the branch, delivery or pickup, the total and when it was placed.
// Never a name, a mobile or an address. At most MY_ORDERS_LIMIT orders, none older than
// MY_ORDERS_DAYS days.
import { isOrderNumber } from './orderNumber.js'
import { isTrackingToken } from './orderTracking.js'

export const MY_ORDERS_KEY = 'bayariq-my-orders'
export const MY_ORDERS_LIMIT = 20
export const MY_ORDERS_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000

// A saved order in the shape the page uses, or null for anything else (an old or broken entry).
function cleanOrder(item) {
  if (!item || typeof item !== 'object') return null
  const { number, token, branchId, mode, total, placedAt } = item
  if (typeof number !== 'string' || !isOrderNumber(number)) return null
  if (!isTrackingToken(token)) return null
  if (typeof branchId !== 'string' || branchId === '') return null
  if (typeof placedAt !== 'string' || Number.isNaN(Date.parse(placedAt))) {
    return null
  }
  return {
    number,
    token,
    branchId,
    mode: mode === 'pickup' ? 'pickup' : 'delivery',
    total: typeof total === 'number' && Number.isFinite(total) ? total : null,
    placedAt,
  }
}

// The orders to show: well formed, placed in the last MY_ORDERS_DAYS days, newest first, at
// most MY_ORDERS_LIMIT. list is whatever localStorage held (it may be anything).
export function recentOrders(list, now = new Date()) {
  if (!Array.isArray(list)) return []
  const oldest = now.getTime() - MY_ORDERS_DAYS * DAY_MS
  return list
    .map(cleanOrder)
    .filter((order) => order && Date.parse(order.placedAt) >= oldest)
    .sort((a, b) => Date.parse(b.placedAt) - Date.parse(a.placedAt))
    .slice(0, MY_ORDERS_LIMIT)
}

// The list with a new order first (an order with the same number is replaced).
export function addMyOrder(list, order, now = new Date()) {
  const others = recentOrders(list, now).filter(
    (item) => item.number !== order.number,
  )
  return recentOrders([order, ...others], now)
}

// ── This device's copy (localStorage) ────────────────────────────────────────────────────────

function readSaved() {
  try {
    return JSON.parse(localStorage.getItem(MY_ORDERS_KEY))
  } catch {
    return null
  }
}

export function loadMyOrders() {
  return recentOrders(readSaved())
}

// Called once an order is saved with its number and token (OrderForm.jsx).
export function rememberMyOrder(order) {
  try {
    localStorage.setItem(
      MY_ORDERS_KEY,
      JSON.stringify(addMyOrder(readSaved(), order)),
    )
  } catch {
    // Storage is full or blocked: the order still has its WhatsApp message and tracking link.
  }
}
