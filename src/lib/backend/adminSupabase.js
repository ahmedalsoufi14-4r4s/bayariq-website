// The panel's side of the backend, with the Supabase library (@supabase/supabase-js, approved for
// the panel only: the shop never loads it). Sign-in, the orders with live updates, and the status
// steps. Row Level Security in the database decides what each login sees, so a manager gets only
// their branch's orders, whatever this file asks for. Pages use admin.js, never this file.
import { createClient } from '@supabase/supabase-js'
import {
  OPEN_STATUSES,
  ORDER_LIST_LIMIT,
  startOfDay,
  startOfNextDay,
} from '../orderFilters.js'
import { backendKey, backendUrl, offerImageUrl } from './config.js'
import {
  ORDER_COLUMNS,
  ORDER_HISTORY_COLUMNS,
  ORDER_ITEM_COLUMNS,
} from './panelQueries.js'
import { readRefusal } from './rest.js'

let client = null

// The visitor came from the link of an invite email (Stage F): Supabase puts "type=invite" in
// the address, which the library takes away once it has signed them in, so it is read first.
const cameFromInvite =
  typeof location !== 'undefined' &&
  /(^|[#&])type=invite(&|$)/.test(location.hash)

export function isInviteLink() {
  return cameFromInvite
}

// Made on first use, so a build without a URL (a fresh copy of the project) never makes one.
// The login is kept in localStorage under our own key: every GitHub Pages site of the same user
// shares one localStorage.
function db() {
  client ??= createClient(backendUrl, backendKey, {
    auth: { storageKey: 'bayariq-admin-auth' },
  })
  return client
}

function toUser(session) {
  return session ? { id: session.user.id, email: session.user.email } : null
}

// A database row (snake_case) in the shape the panel works with (camelCase).
function toOrder(row) {
  return {
    id: row.id,
    number: row.number,
    branchId: row.branch_id,
    mode: row.mode,
    status: row.status,
    cancelReason: row.cancel_reason,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    district: row.district,
    preferredTime: row.preferred_time,
    notes: row.notes,
    extraItems: row.extra_items,
    payment: row.payment,
    changeNote: row.change_note,
    locationUrl: row.location_url,
    distanceKm: row.distance_km === null ? null : Number(row.distance_km),
    subtotal: Number(row.subtotal),
    deliveryFee: row.delivery_fee === null ? null : Number(row.delivery_fee),
    total: Number(row.total),
    language: row.language,
    // The driver the delivery went to (null: none, or a pickup).
    driverId: row.driver_id ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

// Why a sign-in failed, as a short code the panel has a sentence for.
function authErrorCode(error) {
  if (error.code === 'weak_password') return 'weak_password'
  // An owner turned this login off (Users screen).
  if (error.code === 'user_banned') return 'account_off'
  if (error.status === 400 || error.code === 'invalid_credentials') {
    return 'invalid_login'
  }
  if (error.status === 429) return 'too_many_attempts'
  if (!error.status || error.name === 'AuthRetryableFetchError')
    return 'offline'
  return 'unknown'
}

// ── Signing in ─────────────────────────────────────────────────────────────────────────────

export async function getUser() {
  const { data } = await db().auth.getSession()
  return toUser(data.session)
}

// callback(event, user): event is SIGNED_IN, SIGNED_OUT, PASSWORD_RECOVERY (the visitor came from
// a "reset password" email) and others. Gives back the function that stops listening.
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

// Sends the "reset password" email, whose link comes back to this page. The panel says the same
// whether the email is known or not, so nobody can find out who has a login.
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

// The signed-in user's staff row: { role: 'owner' | 'manager', branchId, displayName }, or null
// when the login is not (or no longer) staff. Such a login sees no data at all (RLS).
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

// ── Orders ─────────────────────────────────────────────────────────────────────────────────

// Why a list could not be read, as an Error with a code the screen has a sentence for:
// 'not_allowed' (this login may not read it now), 'offline' or 'unknown'. detail keeps the
// database's own code (42501, PGRST202…), shown small under the message for whoever helps.
function loadError(error) {
  const failure = new Error(error.message || 'load_failed')
  failure.code = writeRefusal(error).code
  failure.detail = error.code ?? null
  return failure
}

// The newest orders that match the filters (see matchesFilters in src/lib/orderFilters.js).
export async function listOrders({ branchId, status, from, to }) {
  let query = db()
    .from('orders')
    .select(ORDER_COLUMNS)
    .order('created_at', { ascending: false })
    .limit(ORDER_LIST_LIMIT)
  if (branchId) query = query.eq('branch_id', branchId)
  if (status === 'open') query = query.in('status', OPEN_STATUSES)
  else if (status !== 'all') query = query.eq('status', status)
  if (from) query = query.gte('created_at', startOfDay(from).toISOString())
  if (to) query = query.lt('created_at', startOfNextDay(to).toISOString())
  const { data, error } = await query
  if (error) throw loadError(error)
  return data.map(toOrder)
}

// How many orders wait for a first step ("new"), for the badge.
export async function countNewOrders(branchId) {
  let query = db()
    .from('orders')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'new')
  if (branchId) query = query.eq('branch_id', branchId)
  const { count, error } = await query
  if (error) throw error
  return count ?? 0
}

// Every staff member's name by login id, deleted ones too (staff_names, for any member who is
// on), so the steps of an order and the maker of an offer keep their names. An empty list when
// the database does not answer: the panel then says "a staff member".
async function staffNames() {
  const { data, error } = await db().rpc('staff_names')
  return new Map(error ? [] : Object.entries(data ?? {}))
}

// The lines of an order and its steps (who and when).
export async function getOrderDetails(orderId) {
  const [items, history, names] = await Promise.all([
    db()
      .from('order_items')
      .select(ORDER_ITEM_COLUMNS)
      .eq('order_id', orderId)
      .order('id'),
    db()
      .from('order_status_history')
      .select(ORDER_HISTORY_COLUMNS)
      .eq('order_id', orderId)
      .order('changed_at'),
    staffNames(),
  ])
  const failed = items.error ?? history.error
  if (failed) throw failed
  return {
    items: items.data.map((row) => ({
      posCode: row.pos_code,
      name: row.name,
      unit: row.unit,
      quantity: row.quantity,
      unitPrice: Number(row.unit_price),
      lineTotal: Number(row.line_total),
      pickupOnly: row.pickup_only,
    })),
    history: history.data.map((row) => ({
      fromStatus: row.from_status,
      toStatus: row.to_status,
      reason: row.reason,
      // null = the customer; '' = a staff member whose name could not be read.
      changedBy:
        row.changed_by === null ? null : (names.get(row.changed_by) ?? ''),
      changedAt: row.changed_at,
    })),
  }
}

// Live updates: callback({ type: 'insert' | 'update', order }) for every order this login may
// see (Supabase Realtime applies the same RLS), and onStatus('live' | 'offline') when the
// connection comes and goes. Gives back the function that stops listening.
export function watchOrders(callback, onStatus) {
  const channel = db()
    .channel('orders')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'orders' },
      (payload) => {
        if (payload.eventType === 'DELETE') return
        callback({
          type: payload.eventType === 'INSERT' ? 'insert' : 'update',
          order: toOrder(payload.new),
        })
      },
    )
    .subscribe((status) =>
      onStatus(status === 'SUBSCRIBED' ? 'live' : 'offline'),
    )
  return () => {
    db().removeChannel(channel)
  }
}

// One step of an order (set_order_status checks the branch, the step and the reason, and writes
// who and when). Answers { ok: true } or { ok: false, code } with the database's code.
export async function setOrderStatus(orderId, status, reason = null) {
  const { error } = await db().rpc('set_order_status', {
    p_order_id: orderId,
    p_status: status,
    p_reason: reason,
  })
  if (!error) return { ok: true }
  return {
    ok: false,
    code: error.message ? readRefusal(error).code : 'offline',
  }
}

// ── Branch settings ────────────────────────────────────────────────────────────────────────

// A branches row (snake_case) as the settings the panel's form works with (src/lib/branchSettings.js).
// The database gives numbers as numbers; Number() only makes sure.
function toSettings(row) {
  return {
    delivers: row.delivers,
    deliveryOffMessage: {
      ar: row.delivery_off_message_ar,
      en: row.delivery_off_message_en,
    },
    hours: row.hours,
    zones: row.zones.map((zone) => ({
      ...zone,
      maxKm: Number(zone.maxKm),
      fee: Number(zone.fee),
    })),
    minimumOrder: Number(row.minimum_order),
    freeFrom: row.free_from === null ? null : Number(row.free_from),
  }
}

// Every branch's settings: [{ id, settings, updatedAt }], or null when the database does not
// answer. (Everyone may read the branches; saving them is what needs a login.)
export async function listBranchSettings() {
  const { data, error } = await db()
    .from('branches')
    .select(
      'id, delivers, delivery_off_message_ar, delivery_off_message_en, hours, zones, minimum_order, free_from, updated_at',
    )
    .order('id')
  if (error) return null
  return data.map((row) => ({
    id: row.id,
    settings: toSettings(row),
    updatedAt: row.updated_at,
  }))
}

// Saves one branch's settings (save_branch_settings checks the branch, the login and every value
// again). { ok: true, updatedAt } or { ok: false, code }.
export async function saveBranchSettings(branchId, settings) {
  const { data, error } = await db().rpc('save_branch_settings', {
    p_branch_id: branchId,
    p_settings: settings,
  })
  if (!error) return { ok: true, updatedAt: data?.updatedAt ?? null }
  return {
    ok: false,
    code: error.message ? readRefusal(error).code : 'offline',
  }
}

// ── Offers and featured products ───────────────────────────────────────────────────────────

// An offers row with its offer_items, as the offer the panel's form works with
// (src/lib/offerSettings.js): camelCase, the products as POS codes in their order, and who made
// it (their role then, and their name now).
function toOffer(row, names) {
  const items = [...row.offer_items].sort(
    (a, b) => a.position - b.position || a.pos_code.localeCompare(b.pos_code),
  )
  return {
    id: row.id,
    titleAr: row.title_ar,
    titleEn: row.title_en,
    detailsAr: row.details_ar,
    detailsEn: row.details_en,
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    branchIds: row.branch_ids,
    active: row.active,
    image: row.image,
    items: items.map((item) => item.pos_code),
    updatedAt: row.updated_at,
    createdBy: row.created_by,
    createdByRole: row.created_by_role,
    createdByName: names.get(row.created_by) ?? '',
  }
}

// Every offer this login may read (staff read all of them, running or not), or null when the
// database does not answer.
export async function listOffers() {
  const [{ data, error }, names] = await Promise.all([
    db()
      .from('offers')
      .select(
        'id, title_ar, title_en, details_ar, details_en, image, starts_on, ends_on, branch_ids, active, updated_at, created_by, created_by_role, offer_items(pos_code, position)',
      ),
    staffNames(),
  ])
  if (error) return null
  return data.map((row) => toOffer(row, names))
}

// Saves an offer, new (no id) or changed (save_offer checks the login, the branches and every
// value again). { ok: true, id } or { ok: false, code }.
export async function saveOffer(offer) {
  const { data, error } = await db().rpc('save_offer', { p_offer: offer })
  if (!error) return { ok: true, id: data?.id ?? null }
  return {
    ok: false,
    code: error.message ? readRefusal(error).code : 'offline',
  }
}

// Puts an offer's picture, already made ready in the browser (src/admin/prepareOfferImage.js),
// in the storage bucket at `path` (the database's policy decides who may use which folder, and
// the bucket takes only small WebP or JPEG files). { ok: true } or { ok: false, code }.
export async function uploadOfferImage(path, blob) {
  const { error } = await db().storage.from('offer-images').upload(path, blob, {
    contentType: blob.type,
    // A file name is never reused, so the browser may keep the picture for a year.
    cacheControl: '31536000',
    upsert: false,
  })
  if (!error) return { ok: true }
  const status = Number(error.statusCode ?? error.status)
  if (status === 413) return { ok: false, code: 'image_too_big' }
  if (status === 400 || status === 401 || status === 403) {
    return { ok: false, code: 'not_allowed' }
  }
  // No status at all: the request never got an answer.
  return { ok: false, code: status ? 'unknown' : 'offline' }
}

// Where an uploaded picture can be seen (the bucket is public to read).
export function getOfferImageUrl(path) {
  return path ? offerImageUrl(path) : null
}

export async function deleteOffer(id) {
  const { error } = await db().rpc('delete_offer', { p_id: id })
  if (!error) return { ok: true }
  return {
    ok: false,
    code: error.message ? readRefusal(error).code : 'offline',
  }
}

// The featured lists: { 'al-mahamid': ['1030757', …], … } in the order chosen; a branch with no
// choice is not in it. Or null when the database does not answer.
export async function listFeatured() {
  const { data, error } = await db()
    .from('featured_products')
    .select('branch_id, pos_code, position')
    .order('position')
  if (error) return null
  const lists = {}
  for (const row of data) (lists[row.branch_id] ??= []).push(row.pos_code)
  return lists
}

// Replaces one branch's featured list (set_featured_products checks the login, the branch and
// that the branch sells each product). { ok: true } or { ok: false, code }.
export async function saveFeatured(branchId, codes) {
  const { error } = await db().rpc('set_featured_products', {
    p_branch_id: branchId,
    p_codes: codes,
  })
  if (!error) return { ok: true }
  return {
    ok: false,
    code: error.message ? readRefusal(error).code : 'offline',
  }
}

// ── Products: hidden ones and the price review (Stage E) ───────────────────────────────────

// All the rows of a table, a page at a time (the API gives at most 1000 per request). Null when
// the database does not answer.
async function readAllRows(table, columns) {
  const PAGE = 1000
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await db()
      .from(table)
      .select(columns)
      .order('pos_code')
      .range(from, from + PAGE - 1)
    if (error) return null
    rows.push(...data)
    if (data.length < PAGE) return rows
  }
}

// Why a write was refused, as a code the panel has a sentence for.
function writeRefusal(error) {
  // 42501: a row policy said no (a manager changing another branch, or a decision of an owner).
  if (error.code === '42501') return { ok: false, code: 'not_allowed' }
  if (!error.message || /fetch|network/i.test(error.message)) {
    return { ok: false, code: 'offline' }
  }
  return { ok: false, code: readRefusal(error).code }
}

// What the staff decided about products, or null when the database does not answer:
//   hidden:  { 'kilo-14': ['1030757', …] }
//   reviews: { '1030757': { kind, decision, name, carton } }
export async function listProductSettings() {
  const [hiddenRows, reviewRows] = await Promise.all([
    readAllRows('hidden_products', 'pos_code, branch_id'),
    readAllRows(
      'product_reviews',
      'pos_code, kind, decision, fixed_name, carton_answer',
    ),
  ])
  if (hiddenRows === null || reviewRows === null) return null
  const hidden = {}
  for (const row of hiddenRows)
    (hidden[row.branch_id] ??= []).push(row.pos_code)
  const reviews = {}
  for (const row of reviewRows) {
    reviews[row.pos_code] = {
      kind: row.kind,
      decision: row.decision,
      name: row.fixed_name,
      carton: row.carton_answer,
    }
  }
  return { hidden, reviews }
}

// Hides a product in a branch, or shows it again. The row policies let a manager change only their
// own branch. Hiding twice is not an error.
export async function setProductHidden(branchId, code, isHidden) {
  if (isHidden) {
    const { error } = await db()
      .from('hidden_products')
      .insert({ pos_code: code, branch_id: branchId })
    // 23505: it was already hidden.
    if (!error || error.code === '23505') return { ok: true }
    return writeRefusal(error)
  }
  const { error } = await db()
    .from('hidden_products')
    .delete()
    .eq('pos_code', code)
    .eq('branch_id', branchId)
  return error ? writeRefusal(error) : { ok: true }
}

// An owner's answer about a product: decision 'approved', 'hidden' or 'fixed' (with the new name
// and/or the carton answer 'onePiece' or 'wholePack'). The database records who decided.
export async function saveReview({ code, kind, decision, name, carton }) {
  const { error } = await db()
    .from('product_reviews')
    .upsert(
      {
        pos_code: code,
        kind,
        decision,
        fixed_name: name ?? null,
        carton_answer: carton ?? null,
      },
      { onConflict: 'pos_code' },
    )
  return error ? writeRefusal(error) : { ok: true }
}

// Takes an answer back: the product is waiting for a review again.
export async function clearReview(code) {
  const { error } = await db()
    .from('product_reviews')
    .delete()
    .eq('pos_code', code)
  return error ? writeRefusal(error) : { ok: true }
}

// The POS codes an owner has already answered (for the counter of what still waits), or null when
// the database does not answer.
export async function listReviewedCodes() {
  const rows = await readAllRows('product_reviews', 'pos_code')
  return rows === null ? null : rows.map((row) => row.pos_code)
}

// ── Team (Stage F, owners only) ────────────────────────────────────────────────────────────

// Every login of the panel: [{ userId, email, newEmail, name, role, branchId, active, signedIn,
// deletedAt, isMe }], owners first and deleted accounts last (without their email). Null when the
// database does not answer. The database lets only owners ask.
export async function listStaff() {
  const { data, error } = await db().rpc('list_staff')
  return error ? null : data
}

// Moves a manager to another branch.
export async function setStaffBranch(userId, branchId) {
  const { error } = await db().rpc('set_staff_branch', {
    p_user_id: userId,
    p_branch: branchId,
  })
  return error ? writeRefusal(error) : { ok: true }
}

// A member's name.
export async function setStaffName(userId, name) {
  const { error } = await db().rpc('set_staff_name', {
    p_user_id: userId,
    p_name: name,
  })
  return error ? writeRefusal(error) : { ok: true }
}

// Calls one of the Team screen's Edge Functions (supabase/functions/), which hold the secret key
// on Supabase. The library sends the owner's own login with the call.
async function callStaffFunction(name, body) {
  const { data, error } = await db().functions.invoke(name, { body })
  if (!error) return data
  // The function answered with a refusal ({ ok: false, code }) and an error status.
  if (error.name === 'FunctionsHttpError') {
    if (error.context?.status === 404)
      return { ok: false, code: 'service_missing' }
    try {
      const answer = await error.context.json()
      if (typeof answer?.code === 'string')
        return { ok: false, code: answer.code }
    } catch {
      // Not the function's own answer: below.
    }
    return { ok: false, code: 'unknown' }
  }
  // The call never reached the function: no internet, or the function is not deployed yet.
  return {
    ok: false,
    code: error.name === 'FunctionsFetchError' ? 'offline' : 'service_missing',
  }
}

// Where a member's email links lead: the panel, or the drivers' screen (driver.html, next to
// admin.html) for a driver.
function pageFor(role) {
  const panel = `${location.origin}${location.pathname}`
  return role === 'driver'
    ? panel.replace(/admin\.html$/, 'driver.html')
    : panel
}

// Invites a branch manager, a driver or an owner: { email, name, role, branchId } → { ok, resent }
// or { ok: false, code }. The invite email's link comes back to this page (a driver's to
// driver.html).
export async function inviteStaff(invite) {
  return callStaffFunction('invite-staff', {
    ...invite,
    redirectTo: pageFor(invite.role),
  })
}

// Turns a login off (it cannot sign in, and sees nothing) or on again.
export async function setStaffActive(userId, active) {
  return callStaffFunction('set-staff-active', { userId, active })
}

// Deletes an account that is already off: { ok, loginChanged } or { ok: false, code }.
export async function deleteStaff(userId) {
  return callStaffFunction('delete-staff', { userId })
}

// Moves a member's login to a new email at once; they get a link there to sign in and choose a
// password, which comes back to this page (a driver's to driver.html). role is the member's.
// { ok, linkSent } or { ok: false, code }.
export async function changeStaffEmail(userId, email, role) {
  return callStaffFunction('change-staff-email', {
    userId,
    email,
    redirectTo: pageFor(role),
  })
}

// ── Drivers and payments ───────────────────────────────────────────────────────────────────

// The drivers of the branches this login sees: [{ userId, name, branchId, active }], or null when
// the database does not answer (the panel then shows no driver warning). Throws an Error with
// the code 'not_allowed' when the database no longer takes this login as an owner or a manager:
// the orders' rules then give an empty list, which must not read as "no orders".
export async function listBranchDrivers() {
  const { data, error } = await db().rpc('list_branch_drivers')
  if (!error) return data
  const failure = loadError(error)
  if (failure.code === 'not_allowed') throw failure
  return null
}

// The payments of a day (payments_summary; null = today, Saudi date; managers today only):
// { ok: true, summary } or { ok: false, code }. Numbers come back as numbers.
export async function getPaymentsSummary(date = null) {
  const { data, error } = await db().rpc('payments_summary', {
    p_date: date || null,
  })
  return error ? writeRefusal(error) : { ok: true, summary: data }
}

// "تم التسليم للفرع": a driver's cash that waits, handed over to the branch now.
// { ok: true, count, amount } or { ok: false, code }.
export async function handOverCash(branchId, driverId) {
  const { data, error } = await db().rpc('hand_over_cash', {
    p_branch_id: branchId,
    p_driver_id: driverId,
  })
  if (error) return writeRefusal(error)
  return { ok: true, count: data.count, amount: Number(data.amount) }
}
