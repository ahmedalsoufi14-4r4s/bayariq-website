// The panel's only door to its backend (admin.html), like index.js is the shop's. The Playwright
// build uses the in-memory stand-in (adminMock.js); every other build Supabase
// (adminSupabase.js). Moving off Supabase means rewriting adminSupabase.js, not the screens.
import * as mockBackend from './adminMock.js'
import * as supabaseBackend from './adminSupabase.js'
import { usesMockBackend } from './config.js'

const backend = usesMockBackend ? mockBackend : supabaseBackend

export { isBackendConfigured } from './config.js'

export const {
  getUser,
  onAuthChange,
  signIn,
  signOut,
  sendPasswordReset,
  setNewPassword,
  getMyStaff,
  listOrders,
  countNewOrders,
  getOrderDetails,
  watchOrders,
  setOrderStatus,
  listBranchSettings,
  saveBranchSettings,
} = backend
