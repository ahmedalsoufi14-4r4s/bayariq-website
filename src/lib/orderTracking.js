// The customer's tracking page (#/track/<number>?k=<token>, TrackPage.jsx): which steps an order
// has and how far it is. Only the status and its times come from the database (track_order), never
// anything personal.

// The order's own token: 64 hex digits (see orders.tracking_token in the database).
const TOKEN_SHAPE = /^[0-9a-f]{64}$/

export function isTrackingToken(token) {
  return typeof token === 'string' && TOKEN_SHAPE.test(token)
}

// The steps the customer sees: received, preparing, on the way (or ready), done.
const STEPS = {
  delivery: ['new', 'preparing', 'out_for_delivery', 'delivered'],
  pickup: ['new', 'preparing', 'ready_for_pickup', 'picked_up'],
}

// How far each status is. A delivery that could not be made was on its way.
const POSITION = {
  new: 0,
  preparing: 1,
  out_for_delivery: 2,
  ready_for_pickup: 2,
  delivery_failed: 2,
  delivered: 3,
  picked_up: 3,
}

// The order no longer changes: the page stops asking.
export function isTrackingFinal(status) {
  return ['delivered', 'picked_up', 'cancelled'].includes(status)
}

// { steps: [{ status, state: 'done' | 'current' | 'todo', at }], notice } for the page.
// notice is 'cancelled' or 'delivery_failed' (a sentence instead of, or under, the steps).
// history: [{ status, at }] from track_order; at is the last time the order reached that step.
export function getTrackingSteps(mode, status, history = []) {
  if (status === 'cancelled') return { steps: [], notice: 'cancelled' }
  const current = POSITION[status] ?? 0
  const lastTime = new Map(history.map((step) => [step.status, step.at]))
  const finished = isTrackingFinal(status)
  const steps = (STEPS[mode] ?? STEPS.delivery).map((step, index) => {
    let state = 'todo'
    if (index < current || (finished && index === current)) state = 'done'
    else if (index === current) state = 'current'
    return {
      status: step,
      state,
      at: state === 'todo' ? null : (lastTime.get(step) ?? null),
    }
  })
  return {
    steps,
    notice: status === 'delivery_failed' ? 'delivery_failed' : null,
  }
}

// "5 ديسمبر، 2:30 م": an order's time in the page's language (TrackPage, MyOrdersPage).
export function formatOrderTime(isoText, locale) {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(isoText))
}
