// The only door between the shop and its backend. Pages and components import from here, never
// from Supabase, so moving off Supabase means rewriting rest.js (and the panel's admin.js), not
// the pages. See docs/admin-plan.md.
// The Playwright build uses the in-memory stand-in (mock.js); every other build the database.
import * as mockBackend from './mock.js'
import * as restBackend from './rest.js'
import { usesMockBackend } from './config.js'

const backend = usesMockBackend ? mockBackend : restBackend

export { isBackendConfigured } from './config.js'

export function placeOrder(order) {
  return backend.placeOrder(order)
}

// An order's status for the tracking page: { status: 'found', order } | 'notFound' | 'offline'.
export function trackOrder(number, token) {
  return backend.trackOrder(number, token)
}

export const TRACK_REFRESH_MS = backend.TRACK_REFRESH_MS

export function getPublicSettings() {
  return backend.getPublicSettings()
}

// The address of an offer's picture, from the path the settings give.
export function offerImageSrc(path) {
  return backend.offerImageSrc(path)
}
