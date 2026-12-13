// The test logins of the panel's in-memory backend (adminMock.js), in a file of their own so the
// Playwright tests can read them without loading the rest. They exist only in the Playwright build.
export const MOCK_ACCOUNTS = [
  {
    id: 'owner-1',
    email: 'owner@example.com',
    password: 'owner-password',
    staff: { role: 'owner', branchId: null, displayName: 'أحمد' },
  },
  {
    id: 'manager-1',
    email: 'manager@example.com',
    password: 'manager-password',
    staff: {
      role: 'manager',
      branchId: 'al-mahamid',
      displayName: 'مدير المحاميد',
    },
  },
  // Opens driver.html (the drivers' screen), never the panel.
  {
    id: 'driver-1',
    email: 'driver@example.com',
    password: 'driver-password',
    staff: {
      role: 'driver',
      branchId: 'al-mahamid',
      displayName: 'مندوب المحاميد',
    },
  },
]
