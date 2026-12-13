// A stand-in for the drivers' backend (driverSupabase.js), for the Playwright tests only (built
// with VITE_BACKEND=mock, see .env.e2e). The same answers and rules as driver_orders,
// driver_pick_up, driver_deliver and driver_fail, on the orders the shop's mock saved
// (mockOrders.js) and the staff the panel's mock keeps (mockStaff.js).
import { getSaudiToday } from '../calendar.js'
import { failProblem, isOpenForDriver, paymentProblem } from '../driverSteps.js'
import { readMockOrders, saveMockOrders } from './mockOrders.js'
import {
  readMockPayments,
  readStaff,
  saveMockPayments,
  saveStaff,
} from './mockStaff.js'

// Short, so the tests see a new order at once.
export const REFRESH_MS = 1000

const SESSION_KEY = 'bayariq-mock-driver-session'
const authListeners = new Set()

function sessionRow() {
  const id = sessionStorage.getItem(SESSION_KEY)
  return readStaff().find((row) => row.userId === id) ?? null
}

function toUser(row) {
  return row ? { id: row.userId, email: row.email } : null
}

// The link of an invite email, as the tests open it: driver.html#type=invite&email=…
function inviteLinkEmail() {
  const params = new URLSearchParams(location.hash.slice(1))
  return params.get('type') === 'invite' ? params.get('email') : null
}

export function isInviteLink() {
  return inviteLinkEmail() !== null
}

export async function getUser() {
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
  if (!row || row.deletedAt) return { ok: false, code: 'invalid_login' }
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

// The signed-in driver who is on, or null (my_driver_branch() in the database).
function driverNow() {
  const row = sessionRow()
  return row?.active && row.role === 'driver' ? row : null
}

const isToday = (iso) => getSaudiToday(new Date(iso)) === getSaudiToday()

export async function getDriverOrders() {
  const me = driverNow()
  if (!me) return { ok: false, code: 'not_allowed' }
  const payments = readMockPayments()
  const orders = readMockOrders()
    .filter(
      (order) =>
        order.driverId === me.userId &&
        order.branchId === me.branchId &&
        order.mode === 'delivery' &&
        (isOpenForDriver(order.status) || isToday(order.updatedAt)),
    )
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
    .map((order) => {
      const shared = {
        id: order.id,
        number: order.number,
        status: order.status,
        district: order.district,
        total: order.total,
        payment: order.payment,
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
      }
      if (!isOpenForDriver(order.status)) {
        const paid = payments.find((payment) => payment.orderId === order.id)
        return {
          ...shared,
          paid: paid ? { method: paid.method, amount: paid.amount } : null,
        }
      }
      return {
        ...shared,
        changeNote: order.changeNote,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        locationUrl: order.locationUrl,
        notes: order.notes,
        preferredTime: order.preferredTime,
        hasExtraItems: Boolean(order.extraItems),
        itemCount: order.items.length,
      }
    })
  const mine = payments.filter(
    (payment) => payment.driverId === me.userId && isToday(payment.recordedAt),
  )
  const sum = (method) =>
    mine
      .filter((payment) => payment.method === method)
      .reduce(
        (total, payment) => Math.round((total + payment.amount) * 100) / 100,
        0,
      )
  return {
    ok: true,
    data: {
      branchId: me.branchId,
      name: me.name,
      orders,
      today: { delivered: mine.length, cash: sum('cash'), card: sum('card') },
    },
  }
}

// One step of the driver's own order, as driver_order() and driver_step() check and write it.
function step(orderId, allowedFrom, to, reason = null, after = () => {}) {
  const me = driverNow()
  if (!me) return { ok: false, code: 'not_allowed' }
  const orders = readMockOrders()
  const order = orders.find((item) => item.id === orderId)
  if (
    !order ||
    order.driverId !== me.userId ||
    order.branchId !== me.branchId ||
    order.mode !== 'delivery'
  ) {
    return { ok: false, code: 'order_not_found' }
  }
  if (!allowedFrom.includes(order.status)) {
    return { ok: false, code: 'step_not_allowed' }
  }
  const now = new Date().toISOString()
  order.history.push({
    fromStatus: order.status,
    toStatus: to,
    reason,
    changedBy: me.name,
    changedAt: now,
  })
  order.status = to
  order.updatedAt = now
  saveMockOrders(orders)
  after(order, me, now)
  return { ok: true }
}

export async function pickUpOrder(orderId) {
  return step(orderId, ['new', 'preparing'], 'out_for_delivery')
}

export async function deliverOrder(orderId, method, amount) {
  if (!driverNow()) return { ok: false, code: 'not_allowed' }
  const problem = paymentProblem(method, amount)
  const order = readMockOrders().find((item) => item.id === orderId)
  // The database checks the order and its step first.
  if (problem && order?.status === 'out_for_delivery') {
    return { ok: false, code: problem }
  }
  return step(
    orderId,
    ['out_for_delivery'],
    'delivered',
    null,
    (done, me, now) => {
      saveMockPayments([
        ...readMockPayments(),
        {
          orderId: done.id,
          orderNumber: done.number,
          branchId: done.branchId,
          method,
          amount,
          driverId: me.userId,
          recordedBy: me.userId,
          recordedAt: now,
          handedOverAt: null,
          handedOverBy: null,
        },
      ])
    },
  )
}

export async function failDelivery(orderId, reason, note = null) {
  if (!driverNow()) return { ok: false, code: 'not_allowed' }
  const problem = failProblem(reason, note)
  const order = readMockOrders().find((item) => item.id === orderId)
  if (problem && order?.status === 'out_for_delivery') {
    return { ok: false, code: problem }
  }
  return step(
    orderId,
    ['out_for_delivery'],
    'delivery_failed',
    reason === 'other' ? note.trim() : reason,
  )
}
