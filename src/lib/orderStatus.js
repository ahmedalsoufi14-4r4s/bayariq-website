// The panel's steps of an order, the same as order_step_allowed in the database
// (supabase/migrations/20261213120000_drivers.sql):
//   new → preparing → out_for_delivery → delivered      (delivery)
//                   → ready_for_pickup → picked_up      (pickup)
//   delivery_failed → preparing                         (the driver could not deliver it)
//   and from any step before the last → cancelled (with a reason)
// The driver's own steps are in driverSteps.js.

export const ORDER_STATUSES = [
  'new',
  'preparing',
  'out_for_delivery',
  'ready_for_pickup',
  'delivered',
  'picked_up',
  'cancelled',
  'delivery_failed',
]

const FINAL_STATUSES = ['delivered', 'picked_up', 'cancelled']

// The one step forward from each status; for "preparing" it depends on delivery or pickup.
function forwardStep(status, mode) {
  if (status === 'new') return 'preparing'
  if (status === 'preparing') {
    return mode === 'delivery' ? 'out_for_delivery' : 'ready_for_pickup'
  }
  if (status === 'out_for_delivery') return 'delivered'
  if (status === 'ready_for_pickup') return 'picked_up'
  // The driver brought it back: the branch prepares it again (or cancels it).
  if (status === 'delivery_failed') return 'preparing'
  return null
}

export function isFinalStatus(status) {
  return FINAL_STATUSES.includes(status)
}

// The statuses an order can move to now, forward step first: ['preparing', 'cancelled'].
export function getNextStatuses(status, mode) {
  if (!ORDER_STATUSES.includes(status) || isFinalStatus(status)) return []
  return [forwardStep(status, mode), 'cancelled']
}

export function canMoveTo(from, to, mode) {
  return getNextStatuses(from, mode).includes(to)
}
