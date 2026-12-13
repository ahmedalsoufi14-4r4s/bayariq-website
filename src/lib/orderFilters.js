// Which orders the panel's list shows, and how a change that arrives live goes into the list.
// The database filters with the same rules (src/lib/backend/adminSupabase.js); the in-memory
// panel for the tests (adminMock.js) uses these directly.
import { ORDER_STATUSES } from './orderStatus.js'

// The orders a branch still has to work on.
export const OPEN_STATUSES = [
  'new',
  'preparing',
  'out_for_delivery',
  'ready_for_pickup',
  'delivery_failed',
]

// The choices of the status filter: the open orders (the default), all of them, or one status.
export const STATUS_FILTERS = ['open', 'all', ...ORDER_STATUSES]

// The panel lists at most this many orders at once (the newest).
export const ORDER_LIST_LIMIT = 200

// "2026-12-05" (a date field's value) as the start of that day in this browser's time zone.
export function startOfDay(dateText) {
  const [year, month, day] = dateText.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function startOfNextDay(dateText) {
  const day = startOfDay(dateText)
  day.setDate(day.getDate() + 1)
  return day
}

// filters: { branchId ('' = every branch the user may see), status (see STATUS_FILTERS),
// from and to ('' or "YYYY-MM-DD", both days included) }.
export function matchesFilters(order, filters) {
  const { branchId = '', status = 'open', from = '', to = '' } = filters
  if (branchId && order.branchId !== branchId) return false
  if (status === 'open' && !OPEN_STATUSES.includes(order.status)) return false
  if (status !== 'open' && status !== 'all' && order.status !== status) {
    return false
  }
  const createdAt = new Date(order.createdAt)
  if (from && createdAt < startOfDay(from)) return false
  if (to && createdAt >= startOfNextDay(to)) return false
  return true
}

export function sortNewestFirst(orders) {
  return [...orders].sort(
    (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
  )
}

// The list after an order arrived or changed: replaced where it was, added when it is new, and
// taken out when it no longer matches the filters (an order marked delivered leaves "open").
export function applyOrderChange(orders, order, filters) {
  const others = orders.filter((item) => item.id !== order.id)
  if (!matchesFilters(order, filters)) return others
  return sortNewestFirst([order, ...others]).slice(0, ORDER_LIST_LIMIT)
}

// 9665XXXXXXXX (as the database keeps it) as people write it in Saudi Arabia: 05XXXXXXXX.
export function localPhone(phone) {
  return /^9665\d{8}$/.test(phone) ? `0${phone.slice(3)}` : phone
}
