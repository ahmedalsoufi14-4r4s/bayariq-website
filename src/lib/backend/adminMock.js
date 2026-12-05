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
  canEditOffer,
  cleanOffer,
  isSoldBy,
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
import { MOCK_ACCOUNTS } from './mockAccounts.js'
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
import { loadProducts } from './staticProducts.js'

const SESSION_KEY = 'bayariq-mock-session'
const authListeners = new Set()
const orderListeners = new Set()

function currentAccount() {
  const id = sessionStorage.getItem(SESSION_KEY)
  return MOCK_ACCOUNTS.find((account) => account.id === id) ?? null
}

function toUser(account) {
  return account ? { id: account.id, email: account.email } : null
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
  return toUser(currentAccount())
}

export function onAuthChange(callback) {
  authListeners.add(callback)
  return () => authListeners.delete(callback)
}

function tellAuth(event) {
  for (const listener of authListeners)
    listener(event, toUser(currentAccount()))
}

export async function signIn(email, password) {
  const account = MOCK_ACCOUNTS.find(
    (item) =>
      item.email === email.trim().toLowerCase() && item.password === password,
  )
  if (!account) return { ok: false, code: 'invalid_login' }
  sessionStorage.setItem(SESSION_KEY, account.id)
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

export async function setNewPassword() {
  return { ok: true }
}

export async function getMyStaff(userId) {
  return MOCK_ACCOUNTS.find((account) => account.id === userId)?.staff ?? null
}

export async function listOrders(filters) {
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

export async function listOffers() {
  return (readMockOffers() ?? []).map(toOffer)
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
  if (!canEditOffer(account.staff, clean)) {
    return { ok: false, code: 'not_allowed' }
  }

  const offers = readMockOffers() ?? []
  const old = clean.id ? offers.find((item) => item.id === clean.id) : null
  if (clean.id && !old) return { ok: false, code: 'unknown_offer' }
  if (old && !canEditOffer(account.staff, old)) {
    return { ok: false, code: 'not_allowed' }
  }
  // A save that does not mention the picture keeps the one it has (as save_offer does).
  const image = 'image' in offer ? clean.image : (old?.image ?? null)
  const saved = {
    ...clean,
    image,
    id: clean.id ?? crypto.randomUUID(),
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
  if (!canEditOffer(account.staff, old)) {
    return { ok: false, code: 'not_allowed' }
  }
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
