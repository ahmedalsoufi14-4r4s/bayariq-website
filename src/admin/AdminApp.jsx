import { useEffect, useState } from 'react'
import { useLanguage } from '../i18n/LanguageContext.js'
import {
  getMyStaff,
  getUser,
  isBackendConfigured,
  onAuthChange,
  signOut,
} from '../lib/backend/admin.js'
import AdminHeader from './AdminHeader.jsx'
import LoginScreen from './LoginScreen.jsx'
import NewPasswordScreen from './NewPasswordScreen.jsx'
import OrdersScreen from './OrdersScreen.jsx'
import { useAdminTitle } from './useAdminTitle.js'

// A short message in a card, for the moments without a screen: loading, no access, no database.
function Notice({ children }) {
  return (
    <main className="mx-auto max-w-md px-4 py-16 text-center">
      <p className="rounded-2xl bg-surface p-6 shadow-sm ring-1 ring-line">
        {children}
      </p>
    </main>
  )
}

// Loads the staff row of the signed-in user: undefined while it loads, null when the login is
// not staff. The key (the user's id) makes it start again for another login.
function StaffGate({ user, children }) {
  const { t } = useLanguage()
  const [staff, setStaff] = useState(undefined)

  useEffect(() => {
    let isCurrent = true
    getMyStaff(user.id)
      .then((row) => isCurrent && setStaff(row))
      .catch(() => isCurrent && setStaff(null))
    return () => {
      isCurrent = false
    }
  }, [user.id])

  if (staff === undefined) return <Notice>{t.admin.loading}</Notice>
  if (staff === null) {
    return (
      <>
        <AdminHeader staff={null} onSignOut={signOut} />
        <Notice>{t.admin.noAccess}</Notice>
      </>
    )
  }
  return children(staff)
}

// The control panel (admin.html): sign in, then the orders. Who may see what is decided by the
// database (Row Level Security): a manager's login only ever gets their branch.
function AdminApp() {
  const { t } = useLanguage()
  // undefined while the saved login is read, null when signed out.
  const [user, setUser] = useState(undefined)
  // The visitor came from a "reset password" email: they choose a new one first.
  const [isRecovery, setIsRecovery] = useState(false)
  // Signed in, the orders screen sets the title (with the number of new orders).
  useAdminTitle(user ? null : t.admin.login.title)

  useEffect(() => {
    if (!isBackendConfigured()) return undefined
    let isCurrent = true
    getUser().then((saved) => isCurrent && setUser(saved))
    const stopListening = onAuthChange((event, nextUser) => {
      if (event === 'PASSWORD_RECOVERY') setIsRecovery(true)
      setUser(nextUser)
    })
    return () => {
      isCurrent = false
      stopListening()
    }
  }, [])

  if (!isBackendConfigured()) return <Notice>{t.admin.notConfigured}</Notice>
  if (user === undefined) return <Notice>{t.admin.loading}</Notice>
  if (!user) return <LoginScreen />
  if (isRecovery) {
    return <NewPasswordScreen onDone={() => setIsRecovery(false)} />
  }
  return (
    <StaffGate key={user.id} user={user}>
      {(staff) => (
        <>
          <AdminHeader staff={staff} onSignOut={signOut} />
          <OrdersScreen staff={staff} />
        </>
      )}
    </StaffGate>
  )
}

export default AdminApp
