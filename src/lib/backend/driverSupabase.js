// The drivers' screen's side of the backend, with the Supabase library (like the panel's
// adminSupabase.js, with a login of its own: a phone can be signed in to both). A driver reads
// nothing from the tables (Row Level Security gives them no rows): their orders, the customer's
// details while an order is open, and their day come only from driver_orders(), and each step goes
// through driver_pick_up, driver_deliver or driver_fail
// (supabase/migrations/20261213120000_drivers.sql). Pages use driver.js, never this file.
import { createClient } from '@supabase/supabase-js'
import { backendKey, backendUrl } from './config.js'
import { readRefusal } from './rest.js'

// How often the screen asks for its orders while it is open (a new order shows within this time).
export const REFRESH_MS = 10_000

let client = null

// The visitor came from the link of an invite email: Supabase puts "type=invite" in the address,
// which the library takes away once it has signed them in, so it is read first.
const cameFromInvite =
  typeof location !== 'undefined' &&
  /(^|[#&])type=invite(&|$)/.test(location.hash)

export function isInviteLink() {
  return cameFromInvite
}

function db() {
  client ??= createClient(backendUrl, backendKey, {
    auth: { storageKey: 'bayariq-driver-auth' },
  })
  return client
}

function toUser(session) {
  return session ? { id: session.user.id, email: session.user.email } : null
}

// Why a sign-in failed, as a short code the screen has a sentence for (as in adminSupabase.js).
function authErrorCode(error) {
  if (error.code === 'weak_password') return 'weak_password'
  if (error.code === 'user_banned') return 'account_off'
  if (error.status === 400 || error.code === 'invalid_credentials') {
    return 'invalid_login'
  }
  if (error.status === 429) return 'too_many_attempts'
  if (!error.status || error.name === 'AuthRetryableFetchError')
    return 'offline'
  return 'unknown'
}

// A refusal of the database as its code ('step_not_allowed'), or 'offline' without an answer.
function refusal(error) {
  if (!error.message || /fetch|network/i.test(error.message)) {
    return { ok: false, code: 'offline' }
  }
  return { ok: false, code: readRefusal(error).code }
}

// ── Signing in ─────────────────────────────────────────────────────────────────────────────

export async function getUser() {
  const { data } = await db().auth.getSession()
  return toUser(data.session)
}

export function onAuthChange(callback) {
  const { data } = db().auth.onAuthStateChange((event, session) =>
    callback(event, toUser(session)),
  )
  return () => data.subscription.unsubscribe()
}

export async function signIn(email, password) {
  const { error } = await db().auth.signInWithPassword({ email, password })
  return error ? { ok: false, code: authErrorCode(error) } : { ok: true }
}

export async function signOut() {
  await db().auth.signOut()
}

// The "reset password" email's link comes back to this page (driver.html).
export async function sendPasswordReset(email) {
  const { error } = await db().auth.resetPasswordForEmail(email, {
    redirectTo: `${location.origin}${location.pathname}`,
  })
  return error ? { ok: false, code: authErrorCode(error) } : { ok: true }
}

export async function setNewPassword(password) {
  const { error } = await db().auth.updateUser({ password })
  return error ? { ok: false, code: authErrorCode(error) } : { ok: true }
}

// The signed-in login's own staff row: { role, branchId, displayName }, or null when it is not
// (or no longer) staff.
export async function getMyStaff(userId) {
  const { data, error } = await db()
    .from('staff')
    .select('role, branch_id, display_name, active')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) throw error
  if (!data?.active) return null
  return {
    role: data.role,
    branchId: data.branch_id,
    displayName: data.display_name,
  }
}

// ── The driver's orders ────────────────────────────────────────────────────────────────────

// { ok: true, data: { branchId, name, orders, today } } or { ok: false, code } ('not_allowed':
// the login is not a driver who is on).
export async function getDriverOrders() {
  const { data, error } = await db().rpc('driver_orders')
  return error ? refusal(error) : { ok: true, data }
}

async function step(name, args) {
  const { error } = await db().rpc(name, args)
  return error ? refusal(error) : { ok: true }
}

// "استلمت من الفرع".
export function pickUpOrder(orderId) {
  return step('driver_pick_up', { p_order_id: orderId })
}

// "تم التسليم": method 'cash' or 'card', amount in riyals.
export function deliverOrder(orderId, method, amount) {
  return step('driver_deliver', {
    p_order_id: orderId,
    p_method: method,
    p_amount: amount,
  })
}

// "تعذّر التسليم": reason (see FAIL_REASONS in src/lib/driverSteps.js), note for 'other'.
export function failDelivery(orderId, reason, note = null) {
  return step('driver_fail', {
    p_order_id: orderId,
    p_reason: reason,
    p_note: note,
  })
}
