// The drivers' screen's only door to its backend (driver.html), like admin.js is the panel's. The
// Playwright build uses the in-memory stand-in (driverMock.js); every other build Supabase
// (driverSupabase.js). Every order and every step goes through the database's driver_* functions,
// which check each time that the login is a driver who is on and that the order is theirs.
import * as mockBackend from './driverMock.js'
import * as supabaseBackend from './driverSupabase.js'
import { usesMockBackend } from './config.js'

const backend = usesMockBackend ? mockBackend : supabaseBackend

export { isBackendConfigured } from './config.js'

export const {
  REFRESH_MS,
  getUser,
  onAuthChange,
  signIn,
  signOut,
  sendPasswordReset,
  setNewPassword,
  isInviteLink,
  getMyStaff,
  getDriverOrders,
  pickUpOrder,
  deliverOrder,
  failDelivery,
} = backend
