import LogoMark from '../components/LogoMark.jsx'
import { BUTTON_ON_MAIN } from '../components/styles.js'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'

// The panel's green bar: the store's mark and "لوحة التحكم", who is signed in (their name, and
// "مالك" or the manager's branch), the language button and Sign out. staff is null for a login
// without access, which still needs Sign out.
function AdminHeader({ staff, onSignOut }) {
  const { t, language, toggleLanguage, localize } = useLanguage()
  const otherLanguage = language === 'ar' ? 'en' : 'ar'
  const branch = store.branches.find((item) => item.id === staff?.branchId)
  const role =
    staff?.role === 'manager' && branch
      ? `${t.admin.header.manager} · ${localize(branch, 'district')}`
      : t.admin.header.owner

  return (
    <header className="surface-main shadow-md shadow-black/10">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <div className="flex items-center gap-2 font-bold">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-logo-paper p-0.5 shadow-sm shadow-black/20">
            <LogoMark className="size-full" />
          </span>
          {t.admin.appName}
        </div>
        {staff && (
          <p className="text-sm">
            {staff.displayName && (
              <span className="font-bold">{staff.displayName} · </span>
            )}
            {role}
          </p>
        )}
        <div className="ms-auto flex items-center gap-2">
          <button
            type="button"
            lang={otherLanguage}
            onClick={toggleLanguage}
            className={`${BUTTON_ON_MAIN} min-h-11 px-3 text-sm`}
          >
            {t.switchLanguage}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className={`${BUTTON_ON_MAIN} min-h-11 px-4 text-sm font-bold`}
          >
            {t.admin.header.signOut}
          </button>
        </div>
      </div>
    </header>
  )
}

export default AdminHeader
