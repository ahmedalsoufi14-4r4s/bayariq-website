// A stand-in for the panel's backend (adminSupabase.js), for the Playwright tests only (built with
// VITE_BACKEND=mock, see .env.e2e; every other build leaves this file out). Same answers, with
// two test logins, the orders the shop's mock saved (mockOrders.js), and live updates between
// tabs through the browser's "storage" event, as Supabase Realtime gives them between computers.
import store from '../../data/store.json'
import {
  cleanBranchSettings,
  settingsFromStore,
  validateBranchSettings,
} from '../branchSettings.js'
import {
  cleanOffer,
  isSoldBy,
  offerLockReason,
  validateFeatured,
  validateOffer,
} from '../offerSettings.js'
import { canMoveTo } from '../orderStatus.js'
import {
  ORDER_LIST_LIMIT,
  matchesFilters,
  sortNewestFirst,
} from '../orderFilters.js'
import {
  MOCK_ORDERS_KEY,
  readMockOrders,
  saveMockOrders,
} from './mockOrders.js'
import {
  readMockFeatured,
  readMockHidden,
  readMockImages,
  readMockOffers,
  readMockReviews,
  readMockSettings,
  saveMockFeatured,
  saveMockHidden,
  saveMockImage,
  saveMockOffers,
  saveMockReviews,
  saveMockSettings,
} from './mockSettings.js'
import { OFFER_IMAGE } from '../offerImage.js'
import {
  cleanEmail,
  cleanInvite,
  cleanName,
  inviteProblem,
  isEmail,
  isStaffName,
} from '../staffRules.js'
import { loadProducts } from './staticProducts.js'
import { getSaudiToday } from '../calendar.js'
import { summarizePayments } from '../payments.js'
import {
  branchDriver,
  readMockPayments,
  readStaff,
  saveMockPayments,
  saveStaff,
} from './mockStaff.js'

const SESSION_KEY = 'bayariq-mock-session'
const authListeners = new Set()
const orderListeners = new Set()

// The login of this tab, turned off or not.
function sessionRow() {
  const id = sessionStorage.getItem(SESSION_KEY)
  return readStaff().find((row) => row.userId === id) ?? null
}

// The login of this tab as the data sees it: nothing at all for one that is off (as RLS does), nor
// for a driver, who sees only the drivers' screen (is_staff() is false for them).
function currentAccount() {
  const row = sessionRow()
  if (!row?.active || row.role === 'driver') return null
  return {
    id: row.userId,
    email: row.email,
    staff: { role: row.role, branchId: row.branchId, displayName: row.name },
  }
}

function toUser(row) {
  return row ? { id: row.userId, email: row.email } : null
}

// The link of an invite email, as the tests open it: admin.html#type=invite&email=… (Supabase's
// own link carries a token instead of the email).
function inviteLinkEmail() {
  const params = new URLSearchParams(location.hash.slice(1))
  return params.get('type') === 'invite' ? params.get('email') : null
}

export function isInviteLink() {
  return inviteLinkEmail() !== null
}

// What this login may see: an owner every branch, a manager theirs (as RLS does).
function visibleOrders() {
  const account = currentAccount()
  if (!account) return []
  const { role, branchId } = account.staff
  return readMockOrders().filter(
    (order) => role === 'owner' || order.branchId === branchId,
  )
}

// The order without its items and history, as the list gets it from the database.
function summary(order) {
  const rest = { ...order }
  delete rest.items
  delete rest.history
  return rest
}

export async function getUser() {
  // The invite link signs the invited person in, to choose their password.
  const invited = readStaff().find(
    (row) => row.email === inviteLinkEmail() && !row.signedIn && !row.deletedAt,
  )
  if (invited) sessionStorage.setItem(SESSION_KEY, invited.userId)
  return toUser(sessionRow())
}

export function onAuthChange(callback) {
  authListeners.add(callback)
  return () => authListeners.delete(callback)
}

function tellAuth(event) {
  for (const listener of authListeners) listener(event, toUser(sessionRow()))
}

export async function signIn(email, password) {
  const row = readStaff().find(
    (item) =>
      item.email === email.trim().toLowerCase() &&
      item.password &&
      item.password === password,
  )
  // A deleted login is closed for good: Supabase no longer knows its email.
  if (!row || row.deletedAt) return { ok: false, code: 'invalid_login' }
  // An owner turned this login off: Supabase refuses it (user_banned).
  if (!row.active) return { ok: false, code: 'account_off' }
  sessionStorage.setItem(SESSION_KEY, row.userId)
  tellAuth('SIGNED_IN')
  return { ok: true }
}

export async function signOut() {
  sessionStorage.removeItem(SESSION_KEY)
  tellAuth('SIGNED_OUT')
}

export async function sendPasswordReset() {
  return { ok: true }
}

// Also how an invited person chooses their first password.
export async function setNewPassword(password) {
  const me = sessionRow()
  if (me) {
    saveStaff(
      readStaff().map((row) =>
        row.userId === me.userId ? { ...row, password, signedIn: true } : row,
      ),
    )
  }
  return { ok: true }
}

export async function getMyStaff(userId) {
  const row = readStaff().find((item) => item.userId === userId)
  if (!row?.active) return null
  return { role: row.role, branchId: row.branchId, displayName: row.name }
}

// A load that failed, as the real backend throws it (adminSupabase.js, loadError).
function loadError(code) {
  const failure = new Error(code)
  failure.code = code
  failure.detail = null
  return failure
}

// The browser tests make the list fail with localStorage 'bayariq-mock-backend' = 'orders-offline'.
function ordersOffline() {
  try {
    return localStorage.getItem('bayariq-mock-backend') === 'orders-offline'
  } catch {
    return false
  }
}

export async function listOrders(filters) {
  if (ordersOffline()) throw loadError('offline')
  return sortNewestFirst(
    visibleOrders().filter((order) => matchesFilters(order, filters)),
  )
    .slice(0, ORDER_LIST_LIMIT)
    .map(summary)
}

export async function countNewOrders(branchId) {
  return visibleOrders().filter(
    (order) =>
      order.status === 'new' && (!branchId || order.branchId === branchId),
  ).length
}

export async function getOrderDetails(orderId) {
  const order = visibleOrders().find((item) => item.id === orderId)
  return { items: order?.items ?? [], history: order?.history ?? [] }
}

function tellOrders(change) {
  const account = currentAccount()
  const { role, branchId } = account?.staff ?? {}
  if (!account || (role !== 'owner' && change.order.branchId !== branchId))
    return
  for (const listener of orderListeners) {
    listener({ ...change, order: summary(change.order) })
  }
}

// Another tab (the shop, or a second panel) saved the orders: what is new or changed goes out.
function handleStorage(event) {
  if (event.key !== MOCK_ORDERS_KEY) return
  let before
  try {
    before = JSON.parse(event.oldValue) ?? []
  } catch {
    before = []
  }
  const known = new Map(before.map((order) => [order.id, order]))
  for (const order of readMockOrders()) {
    const old = known.get(order.id)
    if (!old) tellOrders({ type: 'insert', order })
    else if (old.updatedAt !== order.updatedAt)
      tellOrders({ type: 'update', order })
  }
}

export function watchOrders(callback, onStatus) {
  if (orderListeners.size === 0)
    window.addEventListener('storage', handleStorage)
  orderListeners.add(callback)
  onStatus('live')
  return () => {
    orderListeners.delete(callback)
    if (orderListeners.size === 0) {
      window.removeEventListener('storage', handleStorage)
    }
  }
}

export async function setOrderStatus(orderId, status, reason = null) {
  const account = currentAccount()
  const orders = readMockOrders()
  const order = orders.find((item) => item.id === orderId)
  if (
    !account ||
    !order ||
    !visibleOrders().some((item) => item.id === orderId)
  ) {
    return { ok: false, code: 'order_not_found' }
  }
  if (!canMoveTo(order.status, status, order.mode)) {
    return { ok: false, code: 'step_not_allowed' }
  }
  const cleanReason = reason?.trim() || null
  if (status === 'cancelled' && !cleanReason) {
    return { ok: false, code: 'reason_required' }
  }
  const now = new Date().toISOString()
  order.history.push({
    fromStatus: order.status,
    toStatus: status,
    reason: cleanReason,
    changedBy: account.staff.displayName,
    changedAt: now,
  })
  order.status = status
  if (status === 'cancelled') order.cancelReason = cleanReason
  order.updatedAt = now
  saveMockOrders(orders)
  // Like set_order_status: a delivery marked delivered here is paid as the order says, at the
  // branch.
  if (status === 'delivered') {
    saveMockPayments([
      ...readMockPayments(),
      {
        orderId: order.id,
        orderNumber: order.number,
        branchId: order.branchId,
        method: order.payment,
        amount: order.total,
        driverId: null,
        recordedBy: account.id,
        recordedAt: now,
        handedOverAt: now,
        handedOverBy: account.id,
      },
    ])
  }
  // The storage event only reaches other tabs; this tab hears it here.
  tellOrders({ type: 'update', order })
  return { ok: true }
}

// ── Branch settings ────────────────────────────────────────────────────────────────────────

// Every branch's settings, as the database holds them: what was saved, else store.json's.
export async function listBranchSettings() {
  const saved = readMockSettings()
  return store.branches.map((branch) => ({
    id: branch.id,
    settings: saved[branch.id] ?? settingsFromStore(store, branch),
    updatedAt: null,
  }))
}

// Like save_branch_settings: an owner saves any branch, a manager only their own, and what the
// database would refuse is refused with the same code.
export async function saveBranchSettings(branchId, settings) {
  const account = currentAccount()
  const { role, branchId: ownBranch } = account?.staff ?? {}
  if (!account || (role !== 'owner' && branchId !== ownBranch)) {
    return { ok: false, code: 'not_allowed' }
  }
  if (!store.branches.some((branch) => branch.id === branchId)) {
    return { ok: false, code: 'unknown_branch' }
  }
  const problem = validateBranchSettings(settings)
  if (problem) return { ok: false, code: problem }
  const saved = readMockSettings()
  saved[branchId] = cleanBranchSettings(settings)
  saveMockSettings(saved)
  return { ok: true, updatedAt: new Date().toISOString() }
}

// ── Offers and featured products ───────────────────────────────────────────────────────────

const BRANCH_IDS = store.branches.map((branch) => branch.id)

// The product behind each code, from the site's own product files (like the database's products
// table, which the sync fills from the same files).
async function productsByCode() {
  return new Map((await loadProducts()).map((product) => [product.id, product]))
}

// An offer without the mock's own extra (the categories of its products).
function toOffer(saved) {
  const offer = { ...saved }
  delete offer.itemCategories
  return offer
}

// Each offer with its maker's name now (staff_names), deleted members too.
export async function listOffers() {
  const names = new Map(readStaff().map((row) => [row.userId, row.name]))
  return (readMockOffers() ?? []).map((saved) => ({
    ...toOffer(saved),
    createdByName: names.get(saved.createdBy) ?? '',
  }))
}

// Like save_offer and delete_offer: null when this login may change the offer, else the code.
function offerRefusal(staff, offer) {
  const reason = offerLockReason(staff, offer)
  if (reason === 'owner') return 'owner_offer'
  return reason === null ? null : 'not_allowed'
}

// Like save_offer: the same checks in the same order, and the same codes. An owner saves any
// offer, a manager only one for their branch alone; each product must be sold by one of the
// offer's branches.
export async function saveOffer(offer) {
  const account = currentAccount()
  if (!account) return { ok: false, code: 'not_allowed' }
  const problem = validateOffer(offer, BRANCH_IDS)
  if (problem) return { ok: false, code: problem }
  const clean = cleanOffer(offer)
  const products = await productsByCode()
  const isSold = (code) => {
    const product = products.get(code)
    return product && isSoldBy(product, clean.branchIds, BRANCH_IDS)
  }
  if (!clean.items.every(isSold)) return { ok: false, code: 'invalid_items' }
  // A picture must be in a folder this login may use: a manager's own branch, an owner's "all"
  // or any branch (as offer_problem checks).
  if (clean.image) {
    const folder = clean.image.split('/')[0]
    const { role, branchId } = account.staff
    const isAllowed =
      role === 'owner'
        ? folder === 'all' || BRANCH_IDS.includes(folder)
        : folder === branchId
    if (!isAllowed) return { ok: false, code: 'invalid_image' }
  }
  const offers = readMockOffers() ?? []
  const old = clean.id ? offers.find((item) => item.id === clean.id) : null
  if (clean.id && !old) return { ok: false, code: 'unknown_offer' }
  const refusal = old && offerRefusal(account.staff, old)
  if (refusal) return { ok: false, code: refusal }
  // Who made it stays as it was; a new offer is the login's own.
  const createdBy = old ? old.createdBy : account.id
  const createdByRole = old ? old.createdByRole : account.staff.role
  if (offerRefusal(account.staff, { ...clean, createdByRole })) {
    return { ok: false, code: 'not_allowed' }
  }
  // A save that does not mention the picture keeps the one it has (as save_offer does).
  const image = 'image' in offer ? clean.image : (old?.image ?? null)
  const saved = {
    ...clean,
    image,
    id: clean.id ?? crypto.randomUUID(),
    createdBy,
    createdByRole,
    itemCategories: Object.fromEntries(
      clean.items.map((code) => [code, products.get(code).category]),
    ),
    updatedAt: new Date().toISOString(),
  }
  saveMockOffers(
    old
      ? offers.map((item) => (item.id === saved.id ? saved : item))
      : [...offers, saved],
  )
  return { ok: true, id: saved.id }
}

// Like the storage bucket: a login may put a picture only in its own folder (an owner in "all" or
// a branch's), and only a small WebP or JPEG. The picture is kept in localStorage as a data
// address, which the shop's mock reads back (offerImageSrc in mock.js).
export async function uploadOfferImage(path, blob) {
  const account = currentAccount()
  if (!account) return { ok: false, code: 'not_allowed' }
  const folder = path.split('/')[0]
  const { role, branchId } = account.staff
  const isAllowed =
    role === 'owner'
      ? folder === 'all' || BRANCH_IDS.includes(folder)
      : folder === branchId
  if (!isAllowed) return { ok: false, code: 'not_allowed' }
  if (blob.size > OFFER_IMAGE.maxUploadBytes)
    return { ok: false, code: 'image_too_big' }
  if (!['image/webp', 'image/jpeg'].includes(blob.type)) {
    return { ok: false, code: 'not_allowed' }
  }
  const dataUrl = await new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.readAsDataURL(blob)
  })
  saveMockImage(path, dataUrl)
  return { ok: true }
}

export function getOfferImageUrl(path) {
  return path ? (readMockImages()[path] ?? null) : null
}

export async function deleteOffer(id) {
  const account = currentAccount()
  const offers = readMockOffers() ?? []
  const old = offers.find((item) => item.id === id)
  if (!account) return { ok: false, code: 'not_allowed' }
  if (!old) return { ok: false, code: 'unknown_offer' }
  const refusal = offerRefusal(account.staff, old)
  if (refusal) return { ok: false, code: refusal }
  saveMockOffers(offers.filter((item) => item.id !== id))
  return { ok: true }
}

export async function listFeatured() {
  return Object.fromEntries(
    Object.entries(readMockFeatured() ?? {}).map(([branchId, items]) => [
      branchId,
      items.map((item) => item.id),
    ]),
  )
}

// Like set_featured_products: an owner any branch, a manager their own; each product must be sold
// by that branch and not be pickup only. An empty list removes the branch's choice.
export async function saveFeatured(branchId, codes) {
  const account = currentAccount()
  const { role, branchId: ownBranch } = account?.staff ?? {}
  if (!account || (role !== 'owner' && branchId !== ownBranch)) {
    return { ok: false, code: 'not_allowed' }
  }
  if (!BRANCH_IDS.includes(branchId)) {
    return { ok: false, code: 'unknown_branch' }
  }
  const products = await productsByCode()
  const isFeaturable = (code) => {
    const product = products.get(code)
    return (
      product !== undefined &&
      !product.pickupOnly &&
      product.prices?.[branchId] !== undefined
    )
  }
  if (validateFeatured(codes) || !codes.every(isFeaturable)) {
    return { ok: false, code: 'invalid_featured' }
  }
  const featured = { ...(readMockFeatured() ?? {}) }
  if (codes.length === 0) delete featured[branchId]
  else {
    featured[branchId] = codes.map((code) => ({
      id: code,
      category: products.get(code).category,
    }))
  }
  saveMockFeatured(featured)
  return { ok: true }
}

// ── Products: hidden ones and the price review (Stage E) ───────────────────────────────────

// { hidden: { 'kilo-14': ['code'] }, reviews: { code: { kind, decision, name, carton } } }
export async function listProductSettings() {
  return {
    hidden: readMockHidden() ?? {},
    reviews: readMockReviews() ?? {},
  }
}

// Like the row policies of hidden_products: staff change the products of their own branches.
export async function setProductHidden(branchId, code, isHidden) {
  const account = currentAccount()
  const { role, branchId: ownBranch } = account?.staff ?? {}
  if (!account || (role !== 'owner' && branchId !== ownBranch)) {
    return { ok: false, code: 'not_allowed' }
  }
  const hidden = { ...(readMockHidden() ?? {}) }
  const others = (hidden[branchId] ?? []).filter((item) => item !== code)
  const codes = isHidden ? [...others, code] : others
  if (codes.length === 0) delete hidden[branchId]
  else hidden[branchId] = codes
  saveMockHidden(hidden)
  return { ok: true }
}

// Like product_reviews: only an owner decides, and "fixed" says what it fixed.
export async function saveReview({ code, kind, decision, name, carton }) {
  const account = currentAccount()
  if (account?.staff.role !== 'owner') return { ok: false, code: 'not_allowed' }
  if (!['approved', 'hidden', 'fixed'].includes(decision)) {
    return { ok: false, code: 'invalid_review' }
  }
  if (decision === 'fixed' && !name && !carton) {
    return { ok: false, code: 'invalid_review' }
  }
  saveMockReviews({
    ...(readMockReviews() ?? {}),
    [code]: { kind, decision, name: name ?? null, carton: carton ?? null },
  })
  return { ok: true }
}

export async function clearReview(code) {
  const account = currentAccount()
  if (account?.staff.role !== 'owner') return { ok: false, code: 'not_allowed' }
  const reviews = { ...(readMockReviews() ?? {}) }
  delete reviews[code]
  saveMockReviews(reviews)
  return { ok: true }
}

export async function listReviewedCodes() {
  return Object.keys(readMockReviews() ?? {})
}

// ── Team (Stage F) ─────────────────────────────────────────────────────────────────────────
// The same rules as list_staff, add_staff_member, set_staff_name, set_staff_branch,
// set_staff_active, staff_email_for_change and delete_staff_member
// (supabase/migrations/20261206150000_team_accounts.sql) and the four Edge Functions.

const activeBranchIds = () =>
  store.branches
    .filter((branch) => branch.active !== false)
    .map((branch) => branch.id)

function isOwnerNow() {
  return currentAccount()?.staff.role === 'owner'
}

// A member who is not deleted, or null.
function findMember(list, userId) {
  return list.find((row) => row.userId === userId && !row.deletedAt) ?? null
}

function changeMember(list, userId, changes) {
  saveStaff(
    list.map((row) => (row.userId === userId ? { ...row, ...changes } : row)),
  )
}

export async function listStaff() {
  if (!isOwnerNow()) return null
  const me = currentAccount().id
  const rank = (row) => (row.deletedAt ? 2 : row.role === 'owner' ? 0 : 1)
  return readStaff()
    .map((row) => ({
      userId: row.userId,
      email: row.deletedAt ? null : row.email,
      name: row.name,
      role: row.role,
      branchId: row.branchId,
      active: row.active,
      signedIn: row.signedIn,
      deletedAt: row.deletedAt ?? null,
      isMe: row.userId === me,
    }))
    .sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (a.branchId ?? '').localeCompare(b.branchId ?? '') ||
        a.name.localeCompare(b.name, 'ar'),
    )
}

export async function inviteStaff(input) {
  const invite = cleanInvite(input)
  const problem = inviteProblem(invite, activeBranchIds())
  if (problem) return { ok: false, code: problem }
  if (!isOwnerNow()) return { ok: false, code: 'not_allowed' }
  const list = readStaff()
  const known = list.find((row) => row.email === invite.email && !row.deletedAt)
  if (known) {
    return known.signedIn
      ? { ok: false, code: 'email_taken' }
      : { ok: true, resent: true }
  }
  saveStaff([
    ...list,
    {
      userId: crypto.randomUUID(),
      email: invite.email,
      password: null,
      name: invite.name,
      role: invite.role,
      branchId: invite.role === 'owner' ? null : invite.branchId,
      active: true,
      signedIn: false,
      deletedAt: null,
    },
  ])
  if (invite.role === 'driver') giveWaitingOrders(invite.branchId)
  return { ok: true, resent: false }
}

export async function setStaffName(userId, name) {
  if (!isOwnerNow()) return { ok: false, code: 'not_allowed' }
  const clean = cleanName(name)
  if (!isStaffName(clean)) return { ok: false, code: 'invalid_name' }
  const list = readStaff()
  if (!findMember(list, userId)) return { ok: false, code: 'unknown_staff' }
  changeMember(list, userId, { name: clean })
  return { ok: true }
}

export async function setStaffBranch(userId, branchId) {
  if (!isOwnerNow()) return { ok: false, code: 'not_allowed' }
  const list = readStaff()
  const target = findMember(list, userId)
  if (!target) return { ok: false, code: 'unknown_staff' }
  if (target.role !== 'manager') return { ok: false, code: 'not_a_manager' }
  if (!activeBranchIds().includes(branchId)) {
    return { ok: false, code: 'unknown_branch' }
  }
  changeMember(list, userId, { branchId })
  return { ok: true }
}

// The last owner who is on stays on (and is never deleted).
function isLastOwnerOn(list, target) {
  return (
    target.role === 'owner' &&
    !list.some(
      (row) =>
        row.role === 'owner' &&
        row.active &&
        !row.deletedAt &&
        row.userId !== target.userId,
    )
  )
}

export async function setStaffActive(userId, active) {
  if (!isOwnerNow()) return { ok: false, code: 'not_allowed' }
  if (userId === currentAccount().id) return { ok: false, code: 'not_yourself' }
  const list = readStaff()
  const target = findMember(list, userId)
  if (!target) return { ok: false, code: 'unknown_staff' }
  if (!active && isLastOwnerOn(list, target)) {
    return { ok: false, code: 'last_owner' }
  }
  changeMember(list, userId, { active })
  if (target.role === 'driver') giveWaitingOrders(target.branchId)
  return { ok: true, loginChanged: true }
}

export async function deleteStaff(userId) {
  if (!isOwnerNow()) return { ok: false, code: 'not_allowed' }
  if (userId === currentAccount().id) return { ok: false, code: 'not_yourself' }
  const list = readStaff()
  const target = findMember(list, userId)
  if (!target) return { ok: false, code: 'unknown_staff' }
  if (target.active) return { ok: false, code: 'still_active' }
  if (isLastOwnerOn(list, target)) return { ok: false, code: 'last_owner' }
  changeMember(list, userId, { deletedAt: new Date().toISOString() })
  return { ok: true, loginChanged: true }
}

// Like change-staff-email: the login moves to the new email at once (same password).
export async function changeStaffEmail(userId, email) {
  const clean = cleanEmail(email)
  if (!isEmail(clean)) return { ok: false, code: 'invalid_email' }
  if (!isOwnerNow()) return { ok: false, code: 'not_allowed' }
  const list = readStaff()
  const target = findMember(list, userId)
  if (!target) return { ok: false, code: 'unknown_staff' }
  if (!target.active) return { ok: false, code: 'account_off' }
  if (!target.signedIn) return { ok: false, code: 'not_signed_in' }
  if (target.email === clean) return { ok: false, code: 'same_email' }
  if (list.some((row) => row.email === clean)) {
    return { ok: false, code: 'email_taken' }
  }
  changeMember(list, userId, { email: clean })
  return { ok: true, linkSent: true }
}

// ── Drivers and payments ───────────────────────────────────────────────────────────────────
// The same rules as list_branch_drivers, payments_summary and hand_over_cash
// (supabase/migrations/20261213120000_drivers.sql).

// The branches this login sees: an owner every one, a manager theirs.
function visibleBranchIds() {
  const account = currentAccount()
  if (!account) return []
  return activeBranchIds().filter(
    (id) => account.staff.role === 'owner' || id === account.staff.branchId,
  )
}

// A driver was added or turned on: the branch's orders that wait without a driver who is on go to
// them (the trigger on staff in the database).
function giveWaitingOrders(branchId) {
  const staffList = readStaff()
  const driver = branchDriver(staffList, branchId)
  if (!driver) return
  const isOn = (id) =>
    staffList.some(
      (row) => row.userId === id && row.role === 'driver' && row.active,
    )
  const orders = readMockOrders()
  let changed = false
  for (const order of orders) {
    if (
      order.branchId === branchId &&
      order.mode === 'delivery' &&
      ['new', 'preparing'].includes(order.status) &&
      order.driverId !== driver &&
      (!order.driverId || !isOn(order.driverId))
    ) {
      order.driverId = driver
      order.updatedAt = new Date().toISOString()
      changed = true
    }
  }
  if (changed) saveMockOrders(orders)
}

// Like list_branch_drivers: refused for a login that is no longer an owner or a manager who is on.
export async function listBranchDrivers() {
  const branches = visibleBranchIds()
  if (!currentAccount()) throw loadError('not_allowed')
  return readStaff()
    .filter(
      (row) =>
        row.role === 'driver' &&
        !row.deletedAt &&
        branches.includes(row.branchId),
    )
    .map((row) => ({
      userId: row.userId,
      name: row.name,
      branchId: row.branchId,
      active: row.active,
    }))
}

// date: "YYYY-MM-DD" (Saudi date) or null for today. A manager sees today only.
export async function getPaymentsSummary(date = null) {
  const account = currentAccount()
  if (!account) return { ok: false, code: 'not_allowed' }
  const today = getSaudiToday()
  const day = date || today
  if (day !== today && account.staff.role !== 'owner') {
    return { ok: false, code: 'not_allowed' }
  }
  const staffList = readStaff()
  return {
    ok: true,
    summary: summarizePayments({
      payments: readMockPayments(),
      drivers: staffList
        .filter((row) => row.role === 'driver')
        .map((row) => ({
          userId: row.userId,
          name: row.name,
          branchId: row.branchId,
          deletedAt: row.deletedAt ?? null,
        })),
      branchIds: visibleBranchIds(),
      date: day,
      names: Object.fromEntries(staffList.map((row) => [row.userId, row.name])),
    }),
  }
}

export async function handOverCash(branchId, driverId) {
  const account = currentAccount()
  if (!account || !visibleBranchIds().includes(branchId)) {
    return { ok: false, code: 'not_allowed' }
  }
  const now = new Date().toISOString()
  let count = 0
  let amount = 0
  const payments = readMockPayments().map((payment) => {
    if (
      payment.branchId !== branchId ||
      payment.driverId !== driverId ||
      payment.method !== 'cash' ||
      payment.handedOverAt
    ) {
      return payment
    }
    count += 1
    amount = Math.round((amount + payment.amount) * 100) / 100
    return { ...payment, handedOverAt: now, handedOverBy: account.id }
  })
  if (count === 0) return { ok: false, code: 'nothing_to_hand_over' }
  saveMockPayments(payments)
  return { ok: true, count, amount }
}
