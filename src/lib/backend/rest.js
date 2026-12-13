// The shop's side of the backend: three database functions called with plain fetch, so customers
// never download the Supabase library. Supabase serves every function at
// <url>/rest/v1/rpc/<name> (PostgREST); the publishable key goes in the "apikey" header.
import { backendKey, backendUrl, isBackendConfigured } from './config.js'

// Where a picture of an offer is (the settings give only its path in storage).
export { offerImageUrl as offerImageSrc } from './config.js'

// How long the shop waits for the database before going on without it.
export const ORDER_TIMEOUT_MS = 6000
export const SETTINGS_TIMEOUT_MS = 4000

// The answer of a refused call, { code, detail }, from the error PostgREST sends:
// { "code": "P0001", "message": "item_not_available", "details": "1030757" }.
// A database refusal has a short code as its message; anything else is "unknown".
export function readRefusal(body) {
  const message = typeof body?.message === 'string' ? body.message : ''
  return {
    code: /^[a-z_]+$/.test(message) ? message : 'unknown',
    detail: typeof body?.details === 'string' ? body.details : null,
  }
}

async function callFunction(name, args, timeoutMs) {
  const response = await fetch(`${backendUrl}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: { apikey: backendKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    // Gives up after timeoutMs, so a slow network never holds the order back for long.
    signal: AbortSignal.timeout(timeoutMs),
  })
  const body = await response.json().catch(() => null)
  return { ok: response.ok, status: response.status, body }
}

// Saves an order (see buildOrderPayload in src/lib/orderValidation.js). Answers:
//   { status: 'saved', number: 'MH-1024', total, trackingToken }   the order is in the database
//                                                   (trackingToken: for the tracking link)
//   { status: 'refused', code, detail }             the database said no (code says why)
//   { status: 'offline' }                           no answer: the WhatsApp order still goes out
export async function placeOrder(order) {
  if (!isBackendConfigured()) return { status: 'offline' }
  try {
    const { ok, status, body } = await callFunction(
      'place_order',
      { p_order: order },
      ORDER_TIMEOUT_MS,
    )
    if (ok && body?.number) {
      return {
        status: 'saved',
        number: body.number,
        total: body.total,
        trackingToken: body.trackingToken ?? null,
      }
    }
    // 400 is a refusal by the function; other answers (500, 503…) mean the backend is not well.
    if (status === 400) return { status: 'refused', ...readRefusal(body) }
    return { status: 'offline' }
  } catch {
    return { status: 'offline' }
  }
}

// One order's status for the tracking page (track_order checks the token). Answers:
//   { status: 'found', order: { number, branchId, mode, status, createdAt, updatedAt, steps } }
//   { status: 'notFound' }   no order with that number and token
//   { status: 'offline' }    no answer: the page tries again
// How often the tracking page asks again while the order is not finished.
export const TRACK_REFRESH_MS = 20000

export async function trackOrder(number, token) {
  if (!isBackendConfigured()) return { status: 'offline' }
  try {
    const { ok, status, body } = await callFunction(
      'track_order',
      { p_number: number, p_token: token },
      SETTINGS_TIMEOUT_MS,
    )
    if (ok && body?.number) return { status: 'found', order: body }
    if (status === 400) return { status: 'notFound' }
    return { status: 'offline' }
  } catch {
    return { status: 'offline' }
  }
}

// The settings staff changed in the panel (branches, offers, featured, hidden products, review
// decisions, and which product data the database holds), or null when there is no answer: the
// site then uses its static files.
export async function getPublicSettings() {
  if (!isBackendConfigured()) return null
  try {
    const { ok, body } = await callFunction(
      'get_public_settings',
      {},
      SETTINGS_TIMEOUT_MS,
    )
    return ok && body && typeof body === 'object' ? body : null
  } catch {
    return null
  }
}
