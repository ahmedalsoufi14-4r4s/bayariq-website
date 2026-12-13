import { useState } from 'react'
import { AlertIcon, CheckIcon } from '../components/Icons.jsx'
import LogoMark from '../components/LogoMark.jsx'
import { BUTTON_ACCENT, TEXT_BUTTON } from '../components/styles.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { AUTH_CARD, INPUT } from './fields.js'

// A message under a form: what went wrong (role="alert" reads it out at once) or that it worked.
// Always an icon and words, never color alone.
export function FormMessage({ error, done }) {
  return (
    <div role="alert">
      {(error || done) && (
        <p className="flex items-start gap-2 text-sm font-bold">
          {error ? (
            <AlertIcon className="mt-0.5 size-5 shrink-0" />
          ) : (
            <CheckIcon className="mt-0.5 size-5 shrink-0 text-main-ink" />
          )}
          {error ?? done}
        </p>
      )}
    </div>
  )
}

// Sign in with email and password (logins are made by the owner: there is no sign-up), or ask
// for a "reset password" link. The panel answers the same whether the email is known or not.
// Shared by the panel and the drivers' screen: area names their texts ("admin" or "driver"), and
// signIn and sendPasswordReset come from their own backend (admin.js or driver.js).
function LoginScreen({ area = 'admin', signIn, sendPasswordReset }) {
  const { t, language, toggleLanguage } = useLanguage()
  const texts = t[area].login
  const errors = t[area].errors
  const [mode, setMode] = useState('signIn')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState(null)
  const [resetSent, setResetSent] = useState(false)

  async function handleSignIn(event) {
    event.preventDefault()
    setIsBusy(true)
    setError(null)
    const result = await signIn(email.trim(), password)
    // Signed in: AdminApp hears it and shows the orders.
    if (!result.ok) {
      setIsBusy(false)
      setError(errors[result.code] ?? errors.unknown)
    }
  }

  async function handleReset(event) {
    event.preventDefault()
    setIsBusy(true)
    setError(null)
    const result = await sendPasswordReset(email.trim())
    setIsBusy(false)
    if (result.ok || result.code === 'invalid_login') setResetSent(true)
    else setError(errors[result.code] ?? errors.unknown)
  }

  function switchMode(next) {
    setMode(next)
    setError(null)
    setResetSent(false)
  }

  const isReset = mode === 'reset'

  return (
    <main className="px-4 pb-16">
      <div className="flex justify-end pt-3">
        <button
          type="button"
          lang={language === 'ar' ? 'en' : 'ar'}
          onClick={toggleLanguage}
          className={TEXT_BUTTON}
        >
          {t.switchLanguage}
        </button>
      </div>
      <form
        onSubmit={isReset ? handleReset : handleSignIn}
        aria-labelledby="login-title"
        className={AUTH_CARD}
      >
        <div className="flex items-center gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-logo-paper p-1 shadow-sm ring-1 ring-line">
            <LogoMark className="size-full" />
          </span>
          <div>
            <p className="text-sm text-muted">{t[area].appName}</p>
            <h1 id="login-title" className="text-xl font-bold">
              {isReset ? texts.resetTitle : texts.title}
            </h1>
          </div>
        </div>
        <p className="text-sm text-muted">
          {isReset ? texts.resetHelp : texts.inviteOnly}
        </p>

        <div>
          <label htmlFor="admin-email">{texts.email}</label>
          <input
            id="admin-email"
            type="email"
            dir="ltr"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            autoComplete="username"
            className={INPUT}
          />
        </div>
        {!isReset && (
          <div>
            <label htmlFor="admin-password">{texts.password}</label>
            <input
              id="admin-password"
              type="password"
              dir="ltr"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              autoComplete="current-password"
              className={INPUT}
            />
          </div>
        )}

        <button
          type="submit"
          disabled={isBusy}
          className={`${BUTTON_ACCENT} w-full px-5 py-3`}
        >
          {isReset && texts.resetSubmit}
          {!isReset && (isBusy ? texts.signingIn : texts.submit)}
        </button>
        <FormMessage error={error} done={resetSent ? texts.resetSent : null} />
        <button
          type="button"
          onClick={() => switchMode(isReset ? 'signIn' : 'reset')}
          className={TEXT_BUTTON}
        >
          {isReset ? texts.back : texts.forgot}
        </button>
      </form>
    </main>
  )
}

export default LoginScreen
