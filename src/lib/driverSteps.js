// The delivery driver's screen (driver.html): which buttons an order has, and the checks of the
// two forms ("تم التسليم" with the payment, "تعذّر التسليم" with the reason). The same rules as
// driver_pick_up, driver_deliver and driver_fail in the database
// (supabase/migrations/20261213120000_drivers.sql), which has the last word.

// The statuses in which the driver still works on an order (and sees the customer's details).
export const DRIVER_OPEN_STATUSES = ['new', 'preparing', 'out_for_delivery']

// Why a delivery could not be made. 'other' asks for the driver's own words.
export const FAIL_REASONS = [
  'no_answer',
  'wrong_address',
  'customer_cancelled',
  'other',
]
export const FAIL_NOTE_MAX = 200
export const AMOUNT_MAX = 100000

export function isOpenForDriver(status) {
  return DRIVER_OPEN_STATUSES.includes(status)
}

// The driver's buttons for an order: 'pickUp' ("استلمت من الفرع") before it leaves the branch,
// then 'deliver' and 'fail'. A finished order has none.
export function getDriverActions(status) {
  if (status === 'new' || status === 'preparing') return ['pickUp']
  if (status === 'out_for_delivery') return ['deliver', 'fail']
  return []
}

// The open orders first, the ones on the way at the top, then the oldest first; the finished ones
// last, the newest first.
export function sortDriverOrders(orders) {
  const rank = (order) => {
    if (order.status === 'out_for_delivery') return 0
    return isOpenForDriver(order.status) ? 1 : 2
  }
  return [...orders].sort((a, b) => {
    const byRank = rank(a) - rank(b)
    if (byRank !== 0) return byRank
    const byTime = new Date(a.createdAt) - new Date(b.createdAt)
    return rank(a) === 2 ? -byTime : byTime
  })
}

// Arabic (٠-٩) and Persian (۰-۹) digits to 0-9: the phone's keyboard may type either.
function westernDigits(text) {
  return text.replace(/[٠-٩۰-۹]/g, (digit) => {
    const code = digit.charCodeAt(0)
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660)
  })
}

// "120.5", "١٢٠٫٥" or "120,50" as a number of riyals, or null.
export function parseAmount(text) {
  const clean = westernDigits(String(text ?? ''))
    .trim()
    .replace(/[٫,]/g, '.')
  if (!/^\d+(\.\d+)?$/.test(clean)) return null
  return Number(clean)
}

// What is wrong with the payment of "تم التسليم", as a code with a sentence, or null.
export function paymentProblem(method, amount) {
  if (method !== 'cash' && method !== 'card') return 'invalid_payment'
  if (
    typeof amount !== 'number' ||
    !Number.isFinite(amount) ||
    amount <= 0 ||
    amount > AMOUNT_MAX ||
    Math.round(amount * 100) / 100 !== amount
  ) {
    return 'invalid_amount'
  }
  return null
}

// What is wrong with the reason of "تعذّر التسليم", or null.
export function failProblem(reason, note) {
  if (!FAIL_REASONS.includes(reason)) return 'invalid_reason'
  const clean = (note ?? '').trim()
  if (reason === 'other' && (clean === '' || clean.length > FAIL_NOTE_MAX)) {
    return 'reason_required'
  }
  return null
}

// The change the driver gives back when the customer pays with a larger note: 500 for 120 → 380.
// null when there is no change to give.
export function changeDue(changeNote, total) {
  if (!changeNote || !(changeNote > total)) return null
  return Math.round((changeNote - total) * 100) / 100
}

// The panel's warning on a delivery order that no driver will see: 'noDriver' (the branch had no
// driver who was on), 'driverOff' (its driver was turned off since), or null. drivers is the
// branches' drivers (list_branch_drivers), or null while unknown (then no warning).
export function driverWarning(order, drivers) {
  if (!drivers || order.mode !== 'delivery') return null
  if (!isOpenForDriver(order.status)) return null
  if (!order.driverId) return 'noDriver'
  const driver = drivers.find((item) => item.userId === order.driverId)
  return driver?.active ? null : 'driverOff'
}
