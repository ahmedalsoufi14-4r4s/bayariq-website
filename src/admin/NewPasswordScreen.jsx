import { useState } from 'react'
import { BUTTON_ACCENT } from '../components/styles.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { AUTH_CARD, INPUT } from './fields.js'
import { FormMessage } from './LoginScreen.jsx'

// After the link in a "reset password" email or an invite email (Supabase signs the visitor in
// for this one purpose): choose a new password, then on to the panel. An invited manager is
// welcomed and told what the password is for. Shared by the panel and the drivers' screen, like
// LoginScreen.jsx: area names their texts, setNewPassword comes from their own backend.
function NewPasswordScreen({
  area = 'admin',
  isInvite = false,
  setNewPassword,
  onDone,
}) {
  const { t } = useLanguage()
  const texts = t[area].login
  const errors = t[area].errors
  const [password, setPassword] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const [error, setError] = useState(null)

  async function handleSubmit(event) {
    event.preventDefault()
    setIsBusy(true)
    setError(null)
    const result = await setNewPassword(password)
    setIsBusy(false)
    if (result.ok) onDone()
    else setError(errors[result.code] ?? errors.unknown)
  }

  return (
    <main className="px-4 pb-16">
      <form
        onSubmit={handleSubmit}
        aria-labelledby="new-password-title"
        className={AUTH_CARD}
      >
        <h1 id="new-password-title" className="text-xl font-bold">
          {isInvite ? texts.inviteTitle : texts.newPasswordTitle}
        </h1>
        {isInvite && <p className="text-muted">{texts.inviteHelp}</p>}
        <div>
          <label htmlFor="admin-new-password">{texts.newPassword}</label>
          <input
            id="admin-new-password"
            type="password"
            dir="ltr"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
            minLength={8}
            autoComplete="new-password"
            aria-describedby="admin-new-password-hint"
            className={INPUT}
          />
          <p id="admin-new-password-hint" className="mt-1 text-sm text-muted">
            {texts.newPasswordHint}
          </p>
        </div>
        <button
          type="submit"
          disabled={isBusy}
          className={`${BUTTON_ACCENT} w-full px-5 py-3`}
        >
          {texts.newPasswordSubmit}
        </button>
        <FormMessage error={error} />
      </form>
    </main>
  )
}

export default NewPasswordScreen
