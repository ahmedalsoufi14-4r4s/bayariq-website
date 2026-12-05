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
import FeaturedScreen from './FeaturedScreen.jsx'
import NewPasswordScreen from './NewPasswordScreen.jsx'
import OffersScreen from './OffersScreen.jsx'
import OrdersScreen from './OrdersScreen.jsx'
import SettingsScreen from './SettingsScreen.jsx'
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

// The screens of the panel and the bar that switches between them. The orders screen stays on
// the page (hidden) while the others are open, so new orders keep arriving with their sound, the
// badge and the tab title. The other screens load only when first opened, and then stay.
const SCREENS = {
  orders: OrdersScreen,
  settings: SettingsScreen,
  offers: OffersScreen,
  featured: FeaturedScreen,
}

function Screens({ staff }) {
  const { t } = useLanguage()
  const [screen, setScreen] = useState('orders')
  // The screens opened so far.
  const [opened, setOpened] = useState(['orders'])

  function show(next) {
    setScreen(next)
    setOpened((current) =>
      current.includes(next) ? current : [...current, next],
    )
  }

  return (
    <>
      <nav
        aria-label={t.admin.nav.label}
        className="border-b border-line bg-surface"
      >
        <div className="mx-auto flex max-w-6xl flex-wrap gap-2 px-4 py-2">
          {Object.keys(SCREENS).map((name) => (
            <button
              key={name}
              type="button"
              onClick={() => show(name)}
              aria-current={screen === name ? 'page' : undefined}
              className={`min-h-11 rounded-full px-4 font-bold transition duration-150 ease-out motion-safe:active:scale-96 ${
                screen === name
                  ? 'bg-main-soft text-main-ink ring-1 ring-main-ink'
                  : 'hover:bg-main-soft'
              }`}
            >
              {t.admin.nav[name]}
            </button>
          ))}
        </div>
      </nav>
      {opened.map((name) => {
        const Screen = SCREENS[name]
        return (
          <div key={name} hidden={screen !== name}>
            <Screen staff={staff} />
          </div>
        )
      })}
    </>
  )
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
          <Screens staff={staff} />
        </>
      )}
    </StaffGate>
  )
}

export default AdminApp
