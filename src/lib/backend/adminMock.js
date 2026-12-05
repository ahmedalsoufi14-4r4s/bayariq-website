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
import { readMockSettings, saveMockSettings } from './mockSettings.js'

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
