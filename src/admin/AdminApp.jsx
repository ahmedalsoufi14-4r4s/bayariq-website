import { useEffect, useState } from 'react'
import {
  CartIcon,
  GridIcon,
  HeartIcon,
  StoreIcon,
  TagIcon,
  UsersIcon,
} from '../components/Icons.jsx'
import { useLanguage } from '../i18n/LanguageContext.js'
import {
  getMyStaff,
  getUser,
  isBackendConfigured,
  isInviteLink,
  listReviewedCodes,
  loadReviewIds,
  onAuthChange,
  sendPasswordReset,
  setNewPassword,
  signIn,
  signOut,
} from '../lib/backend/admin.js'
import { fillIn } from '../lib/text.js'
import AdminHeader from './AdminHeader.jsx'
import LoginScreen from './LoginScreen.jsx'
import FeaturedScreen from './FeaturedScreen.jsx'
import NewPasswordScreen from './NewPasswordScreen.jsx'
import OffersScreen from './OffersScreen.jsx'
import OrdersScreen from './OrdersScreen.jsx'
import ProductsScreen from './ProductsScreen.jsx'
import SettingsScreen from './SettingsScreen.jsx'
import UsersScreen from './UsersScreen.jsx'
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
  // A driver's login works only on the drivers' screen (the database shows them nothing here).
  if (staff.role === 'driver') {
    return (
      <>
        <AdminHeader staff={null} onSignOut={signOut} />
        <Notice>
          {t.admin.noAccessDriver}{' '}
          <a
            href="driver.html"
            className="font-bold text-main-ink underline underline-offset-4"
          >
            {t.admin.openDriverScreen}
          </a>
        </Notice>
      </>
    )
  }
  return children(staff)
}

// The screens of the panel and the bar that switches between them. The orders screen stays on
// the page (hidden) while the others are open, so new orders keep arriving with their sound, the
// badge and the tab title. The other screens load only when first opened, and then stay. Users is
// for owners only (the database refuses everyone else anyway).
const SCREENS = {
  orders: OrdersScreen,
  offers: OffersScreen,
  featured: FeaturedScreen,
  products: ProductsScreen,
  settings: SettingsScreen,
  users: UsersScreen,
}
const OWNER_ONLY = ['users']

// The icon above each name in the bottom bar of a phone.
const SCREEN_ICONS = {
  orders: CartIcon,
  offers: TagIcon,
  featured: HeartIcon,
  products: GridIcon,
  settings: StoreIcon,
  users: UsersIcon,
}

function Screens({ staff }) {
  const { t } = useLanguage()
  const [screen, setScreen] = useState('orders')
  // The screens opened so far.
  const [opened, setOpened] = useState(['orders'])
  // The offer steps are open: a phone's bottom bar is hidden meanwhile (see OffersScreen).
  const [isInFlow, setIsInFlow] = useState(false)
  // Owners: how many price questions wait for an answer (null until known), on the Products tab.
  const [waiting, setWaiting] = useState(null)

  useEffect(() => {
    if (staff.role !== 'owner') return undefined
    let isCurrent = true
    Promise.all([loadReviewIds(), listReviewedCodes()])
      .then(([ids, answered]) => {
        if (isCurrent && ids && answered) {
          const done = new Set(answered)
          setWaiting(ids.filter((id) => !done.has(id)).length)
        }
      })
      .catch(() => {})
    return () => {
      isCurrent = false
    }
  }, [staff.role])

  const names = Object.keys(SCREENS).filter(
    (name) => staff.role === 'owner' || !OWNER_ONLY.includes(name),
  )

  function show(next) {
    setScreen(next)
    setOpened((current) =>
      current.includes(next) ? current : [...current, next],
    )
  }

  return (
    <>
      {/* A phone's bottom bar like an app's (icon over name, 64px tall); from md up a bar under the header. */}
      <nav
        aria-label={t.admin.nav.label}
        className={`fixed inset-x-0 bottom-0 z-30 h-16 border-t border-line bg-surface md:static md:h-auto md:border-t-0 md:border-b ${isInFlow ? 'max-md:hidden' : ''}`}
      >
        <div
          className={`mx-auto grid h-full max-w-6xl md:flex md:flex-wrap md:gap-2 md:px-4 md:py-2 ${
            names.length === 6 ? 'grid-cols-6' : 'grid-cols-5'
          }`}
        >
          {names.map((name) => {
            const Icon = SCREEN_ICONS[name]
            const isCurrent = screen === name
            return (
              <button
                key={name}
                type="button"
                onClick={() => show(name)}
                aria-current={isCurrent ? 'page' : undefined}
                aria-describedby={
                  name === 'products' && waiting > 0 ? 'nav-waiting' : undefined
                }
                className={`flex flex-col items-center justify-center gap-0.5 text-sm font-bold transition duration-150 ease-out motion-safe:active:scale-95 md:min-h-11 md:flex-row md:gap-2 md:rounded-full md:px-4 md:text-base ${
                  isCurrent
                    ? 'bg-main-soft text-main-ink md:ring-1 md:ring-main-ink'
                    : 'text-muted hover:bg-main-soft hover:text-ink'
                }`}
              >
                <span className="relative">
                  <Icon className="size-6" />
                  {name === 'products' && waiting > 0 && (
                    <span
                      aria-hidden="true"
                      className="absolute -top-1.5 -end-3 flex min-w-5 items-center justify-center rounded-full bg-accent px-1 text-xs font-bold text-on-accent"
                    >
                      {waiting}
                    </span>
                  )}
                </span>
                {t.admin.nav[name]}
              </button>
            )
          })}
          {/* What the Products tab's counter says, read as its description (the name stays "Products"). */}
          <span id="nav-waiting" hidden>
            {fillIn(t.admin.nav.waiting, { count: waiting })}
          </span>
        </div>
      </nav>
      {/* Room for the phone's bottom bar (none while it is hidden). */}
      <div className={isInFlow ? 'pb-0' : 'pb-20 md:pb-0'}>
        {opened.map((name) => {
          const Screen = SCREENS[name]
          return (
            <div key={name} hidden={screen !== name}>
              <Screen
                staff={staff}
                onFlowChange={setIsInFlow}
                onWaitingChange={setWaiting}
              />
            </div>
          )
        })}
      </div>
    </>
  )
}

// The control panel (admin.html): sign in, then the orders. Who may see what is decided by the
// database (Row Level Security): a manager's login only ever gets their branch.
function AdminApp() {
  const { t } = useLanguage()
  // undefined while the saved login is read, null when signed out.
  const [user, setUser] = useState(undefined)
  // The visitor came from a "reset password" email, or from an invite (Users screen): they choose
  // a new password first.
  const [isRecovery, setIsRecovery] = useState(false)
  const [isInvite, setIsInvite] = useState(() => isInviteLink())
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
  if (!user) {
    return <LoginScreen signIn={signIn} sendPasswordReset={sendPasswordReset} />
  }
  if (isRecovery || isInvite) {
    return (
      <NewPasswordScreen
        isInvite={isInvite}
        setNewPassword={setNewPassword}
        onDone={() => {
          setIsRecovery(false)
          setIsInvite(false)
          // The invite link's address is used up: a reload must not ask again.
          history.replaceState(null, '', location.pathname + location.search)
        }}
      />
    )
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
