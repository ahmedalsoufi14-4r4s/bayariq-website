// Everyone who may sign in to the in-memory backend (the panel's adminMock.js and the drivers'
// driverMock.js), as the database's staff table with the emails of auth.users (list_staff): the
// test logins at first (mockAccounts.js), then whoever an owner invites. Kept in localStorage, so
// a second tab sees the same people, and the shop's mock gives a new delivery order to the
// branch's driver (mock.js). Only the Playwright build uses this.
import { MOCK_ACCOUNTS } from './mockAccounts.js'

export const STAFF_KEY = 'bayariq-mock-staff'

export function readStaff() {
  try {
    const saved = JSON.parse(localStorage.getItem(STAFF_KEY))
    if (Array.isArray(saved)) return saved
  } catch {
    // Nothing saved yet: the test logins.
  }
  return MOCK_ACCOUNTS.map((account) => ({
    userId: account.id,
    email: account.email,
    password: account.password,
    name: account.staff.displayName,
    role: account.staff.role,
    branchId: account.staff.branchId,
    active: true,
    signedIn: true,
    deletedAt: null,
  }))
}

export function saveStaff(list) {
  localStorage.setItem(STAFF_KEY, JSON.stringify(list))
}

// The branch's driver who is on (the first one made), like branch_driver() in the database.
export function branchDriver(list, branchId) {
  return (
    list.find(
      (row) =>
        row.role === 'driver' &&
        row.active &&
        !row.deletedAt &&
        row.branchId === branchId,
    )?.userId ?? null
  )
}

// The payments of delivered orders (order_payments), shared by the panel's and the drivers' mocks.
export const MOCK_PAYMENTS_KEY = 'bayariq-mock-payments'

export function readMockPayments() {
  try {
    const saved = JSON.parse(localStorage.getItem(MOCK_PAYMENTS_KEY))
    return Array.isArray(saved) ? saved : []
  } catch {
    return []
  }
}

export function saveMockPayments(list) {
  localStorage.setItem(MOCK_PAYMENTS_KEY, JSON.stringify(list))
}
