// The order sent to the database (place_order in supabase/migrations/20261205120100_functions.sql)
// and the checks the site can make before sending it. The database makes them all again, plus the
// ones that need its data (prices, stock, hidden items, minimum order, distance, spam limits), so
// these are only for a clear message on the page. The error codes are the database's.

// The longest each text may be, the most lines in one order and the most of one product.
export const ORDER_LIMITS = {
  name: 60,
  district: 80,
  time: 80,
  notes: 500,
  extraItems: 1000,
  lines: 100,
  quantity: 99,
}

// The notes a branch gives change for (store.json "payment.changeNotes"; the database has the same).
const CHANGE_NOTES = [50, 100, 200, 500]

// Arabic (٠-٩) and Persian (۰-۹) digits to 0-9: people type phone numbers with either keyboard.
function westernDigits(text) {
  return text.replace(/[٠-٩۰-۹]/g, (digit) => {
    const code = digit.charCodeAt(0)
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660)
  })
}

// A Saudi mobile number as 9665XXXXXXXX, or null. Accepts "05X XXX XXXX", "5XXXXXXXX",
// "+966 5X…" and "00966 5X…", with spaces or dashes.
export function normalizePhone(text) {
  const digits = westernDigits(String(text ?? '')).replace(/\D/g, '')
  if (/^009665\d{8}$/.test(digits)) return digits.slice(2)
  if (/^9665\d{8}$/.test(digits)) return digits
  if (/^05\d{8}$/.test(digits)) return `966${digits.slice(1)}`
  if (/^5\d{8}$/.test(digits)) return `966${digits}`
  return null
}

// The order as place_order takes it. lines are the cart lines ({ product, quantity,
// isAvailable }); products the chosen branch does not sell are left out, and so are cartons and
// packs (pickupOnly) from a delivery, as in the WhatsApp message. customer holds the form's
// fields: name, phone, district, time, notes, payment ('cash' or 'card'), change ('exact' or a
// note) and website (the honeypot, empty for people). distanceKm and locationUrl only when the
// customer shared their place for a delivery.
export function buildOrderPayload({
  lines,
  extraItems,
  customer,
  method,
  branchId,
  distanceKm = null,
  locationUrl = null,
  language,
}) {
  const items = lines
    .filter((line) => line.isAvailable !== false)
    .filter((line) => method !== 'delivery' || !line.product.pickupOnly)
    .map((line) => ({ posCode: line.product.id, quantity: line.quantity }))
  const isCash = customer.payment === 'cash'
  return {
    branchId,
    mode: method,
    name: customer.name?.trim() ?? '',
    phone: customer.phone?.trim() ?? '',
    district: customer.district?.trim() ?? '',
    time: customer.time?.trim() ?? '',
    notes: customer.notes?.trim() ?? '',
    extraItems: extraItems?.trim() ?? '',
    payment: customer.payment,
    change:
      !isCash || customer.change === 'exact'
        ? 'exact'
        : Number(customer.change),
    distanceKm: method === 'delivery' ? distanceKm : null,
    locationUrl: method === 'delivery' ? locationUrl : null,
    language,
    items,
    website: customer.website ?? '',
  }
}

// The problems the site can see in an order before sending it, as the database's error codes
// ('invalid_phone', …); an empty list when it looks right. branch is the chosen branch from
// store.json (or its runtime settings).
export function validateOrder(order, branch) {
  const errors = []
  const tooLong = (text, limit) => (text ?? '').length > limit

  if ((order.website ?? '') !== '') return ['order_refused']
  if (!normalizePhone(order.phone)) errors.push('invalid_phone')
  if (!order.name || tooLong(order.name, ORDER_LIMITS.name)) {
    errors.push('invalid_name')
  }
  if (
    tooLong(order.district, ORDER_LIMITS.district) ||
    tooLong(order.time, ORDER_LIMITS.time) ||
    tooLong(order.notes, ORDER_LIMITS.notes) ||
    tooLong(order.extraItems, ORDER_LIMITS.extraItems)
  ) {
    errors.push('text_too_long')
  }

  if (!branch || branch.id !== order.branchId) errors.push('unknown_branch')
  if (order.mode !== 'delivery' && order.mode !== 'pickup') {
    errors.push('invalid_mode')
  } else if (order.mode === 'delivery' && branch && branch.delivers !== true) {
    errors.push('branch_does_not_deliver')
  }

  const items = order.items ?? []
  const codes = new Set(items.map((item) => item.posCode))
  if (items.length === 0 && !order.extraItems) errors.push('empty_order')
  if (items.length > ORDER_LIMITS.lines) errors.push('too_many_items')
  if (codes.size !== items.length) errors.push('invalid_items')
  const badQuantity = items.some(
    ({ quantity }) =>
      !Number.isInteger(quantity) ||
      quantity < 1 ||
      quantity > ORDER_LIMITS.quantity,
  )
  if (badQuantity) errors.push('invalid_quantity')

  if (order.payment !== 'cash' && order.payment !== 'card') {
    errors.push('invalid_payment')
  } else if (
    order.payment === 'cash' &&
    order.change !== 'exact' &&
    !CHANGE_NOTES.includes(order.change)
  ) {
    errors.push('invalid_change')
  }
  return errors
}

// Every code place_order can answer with, so each one has a sentence in ar.json and en.json.
export const ORDER_ERROR_CODES = [
  'order_refused',
  'invalid_phone',
  'invalid_name',
  'text_too_long',
  'unknown_branch',
  'invalid_mode',
  'branch_does_not_deliver',
  'too_many_orders',
  'invalid_items',
  'empty_order',
  'too_many_items',
  'invalid_quantity',
  'item_not_available',
  'pickup_only_in_delivery',
  'below_minimum',
  'invalid_distance',
  'too_far',
  'invalid_payment',
  'invalid_change',
]
