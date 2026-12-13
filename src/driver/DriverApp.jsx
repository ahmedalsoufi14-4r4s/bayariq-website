import { useCallback, useEffect, useState } from 'react'
import LoginScreen from '../admin/LoginScreen.jsx'
import NewPasswordScreen from '../admin/NewPasswordScreen.jsx'
import LogoMark from '../components/LogoMark.jsx'
import { BUTTON_ON_MAIN } from '../components/styles.js'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import {
  getMyStaff,
  getUser,
  isBackendConfigured,
  isInviteLink,
  onAuthChange,
  sendPasswordReset,
  setNewPassword,
  signIn,
  signOut,
} from '../lib/backend/driver.js'
import { fillIn } from '../lib/text.js'
import DriverOrders from './DriverOrders.jsx'

// A short message in a card, for the moments without orders: loading, no access, no database.
function Notice({ children }) {
  return (
    <main className="mx-auto max-w-md px-4 py-16 text-center text-lg">
      <div className="rounded-2xl bg-surface p-6 shadow-sm ring-1 ring-line">
        {children}
      </div>
    </main>
  )
}

// The green bar on top: the logo, the driver's name and branch, the language and "خروج".
function DriverHeader({ staff }) {
  const { t, language, toggleLanguage, localize } = useLanguage()
  const branch = store.branches.find((item) => item.id === staff?.branchId)

  return (
    <header className="surface-main shadow-md shadow-black/10">
      <div className="mx-auto flex max-w-xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-logo-paper p-1 shadow-sm shadow-black/20">
          <LogoMark className="size-full" />
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-bold">{t.driver.appName}</h1>
          {staff && (
            <p>
              {staff.displayName}
              {branch &&
                ` · ${fillIn(t.driver.branch, { branch: localize(branch, 'district') })}`}
            </p>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            lang={language === 'ar' ? 'en' : 'ar'}
            onClick={toggleLanguage}
            className={`${BUTTON_ON_MAIN} min-h-11 px-3`}
          >
            {t.switchLanguage}
          </button>
          <button
            type="button"
            onClick={signOut}
            className={`${BUTTON_ON_MAIN} min-h-11 px-4 font-bold`}
          >
            {t.driver.signOut}
          </button>
        </div>
      </div>
    </header>
  )
}

// Loads the signed-in login's staff row and lets only a driver who is on see the orders. A
// manager or owner gets a link to the panel; a turned-off driver a plain message. When the database
// stops taking the login as a driver while the screen is open, the orders go away at once.
function DriverGate({ user }) {
  const { t } = useLanguage()
  // undefined while it loads, null when the login is not staff or is turned off.
  const [staff, setStaff] = useState(undefined)
  const [isOff, setIsOff] = useState(false)
  const turnOff = useCallback(() => setIsOff(true), [])

  useEffect(() => {
    let isCurrent = true
    getMyStaff(user.id)
      .then((row) => isCurrent && setStaff(row))
      .catch(() => isCurrent && setStaff(null))
    return () => {
      isCurrent = false
    }
  }, [user.id])

  if (staff === undefined) return <Notice>{t.driver.loading}</Notice>
  let notice = null
  if (staff === null || isOff) notice = <p>{t.driver.accountOff}</p>
  else if (staff.role !== 'driver') {
    notice = (
      <p>
        {t.driver.notDriver}{' '}
        <a
          href="admin.html"
          className="font-bold text-main-ink underline underline-offset-4"
        >
          {t.driver.openPanel}
        </a>
      </p>
    )
  }
  return (
    <>
      <DriverHeader staff={notice ? null : staff} />
      {notice ? (
        <Notice>{notice}</Notice>
      ) : (
        <DriverOrders onAccountOff={turnOff} />
      )}
    </>
  )
}

// The delivery drivers' screen (driver.html): sign in, then the orders of the driver's branch that
// were given to them. Every order and step goes through the database's driver_* functions, which
// check each time that the login is a driver who is on and that the order is theirs.
function DriverApp() {
  const { t } = useLanguage()
  // undefined while the saved login is read, null when signed out.
  const [user, setUser] = useState(undefined)
  const [isRecovery, setIsRecovery] = useState(false)
  const [isInvite, setIsInvite] = useState(() => isInviteLink())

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

  // Signed in, the orders set the title (with the number of orders waiting).
  useEffect(() => {
    if (!user) document.title = t.driver.pageTitle
  }, [user, t])

  if (!isBackendConfigured()) return <Notice>{t.driver.notConfigured}</Notice>
  if (user === undefined) return <Notice>{t.driver.loading}</Notice>
  if (!user) {
    return (
      <LoginScreen
        area="driver"
        signIn={signIn}
        sendPasswordReset={sendPasswordReset}
      />
    )
  }
  if (isRecovery || isInvite) {
    return (
      <NewPasswordScreen
        area="driver"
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
  return <DriverGate key={user.id} user={user} />
}

export default DriverApp
