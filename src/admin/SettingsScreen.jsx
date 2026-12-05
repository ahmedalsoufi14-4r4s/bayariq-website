import { useEffect, useState } from 'react'
import { PlusIcon, CloseIcon } from '../components/Icons.jsx'
import {
  BUTTON_ACCENT,
  BUTTON_OUTLINE,
  ICON_BUTTON,
} from '../components/styles.js'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { listBranchSettings, saveBranchSettings } from '../lib/backend/admin.js'
import {
  SETTINGS_LIMITS,
  cleanBranchSettings,
  draftToSettings,
  settingsToDraft,
  validateBranchSettings,
} from '../lib/branchSettings.js'
import { fillIn } from '../lib/text.js'
import { INPUT } from './fields.js'
import { FormMessage } from './LoginScreen.jsx'

const SECTION =
  'space-y-4 rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-line'
// A number box: always left to right (digits and the minus sign keep their order in Arabic).
const NUMBER_INPUT = `${INPUT} rtl:text-end`

// A labelled text or number box. The label sits above, like the shop's order form.
function Field({ id, label, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="text-sm font-bold">
        {label}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  )
}

// One branch's settings as a form. It starts from `initial` and keeps its own draft: the screen
// gives it a new key when another branch is chosen, so the draft never has to be reset by hand.
// Everything is checked here first (validateBranchSettings), and again by the database.
function BranchSettingsForm({ branchId, initial, onSaved }) {
  const { t } = useLanguage()
  const texts = t.admin.settings
  const [draft, setDraft] = useState(() => settingsToDraft(initial))
  const [isSaving, setIsSaving] = useState(false)
  const [message, setMessage] = useState({ error: null, done: null })

  // Any edit clears the last message, so "Saved" never stays beside unsaved changes.
  function change(update) {
    setDraft((current) => update(current))
    setMessage({ error: null, done: null })
  }

  function setField(name, value) {
    change((current) => ({ ...current, [name]: value }))
  }

  function setOffMessage(language, value) {
    change((current) => ({
      ...current,
      deliveryOffMessage: { ...current.deliveryOffMessage, [language]: value },
    }))
  }

  // Changes one row of "hours" or "zones".
  function setRow(list, index, name, value) {
    change((current) => ({
      ...current,
      [list]: current[list].map((row, position) =>
        position === index ? { ...row, [name]: value } : row,
      ),
    }))
  }

  function removeRow(list, index) {
    change((current) => ({
      ...current,
      [list]: current[list].filter((_, position) => position !== index),
    }))
  }

  function addZone() {
    change((current) => ({
      ...current,
      zones: [
        ...current.zones,
        { maxKm: '', fee: '', time_ar: '', time_en: '' },
      ],
    }))
  }

  function addHours() {
    change((current) => ({
      ...current,
      hours: [
        ...current.hours,
        { days_ar: '', days_en: '', time_ar: '', time_en: '' },
      ],
    }))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const settings = draftToSettings(draft)
    const problem = validateBranchSettings(settings)
    if (problem) {
      setMessage({ error: t.admin.errors[problem], done: null })
      return
    }
    setIsSaving(true)
    const cleaned = cleanBranchSettings(settings)
    const result = await saveBranchSettings(branchId, cleaned)
    setIsSaving(false)
    if (!result.ok) {
      setMessage({
        error: t.admin.errors[result.code] ?? t.admin.errors.unknown,
        done: null,
      })
      return
    }
    setMessage({ error: null, done: texts.saved })
    onSaved(branchId, cleaned, result.updatedAt)
  }

  const id = (name) => `${branchId}-${name}`

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <section aria-labelledby={id('delivery-title')} className={SECTION}>
        <h2 id={id('delivery-title')} className="text-lg font-bold">
          {texts.delivery.title}
        </h2>
        <div>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 font-bold">
            <input
              type="checkbox"
              checked={draft.delivers}
              onChange={(event) => setField('delivers', event.target.checked)}
              aria-describedby={id('delivers-hint')}
              className="size-5 accent-main-ink"
            />
            {texts.delivery.delivers}
          </label>
          <p id={id('delivers-hint')} className="text-sm text-muted">
            {texts.delivery.deliversHint}
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {['ar', 'en'].map((language) => (
            <Field
              key={language}
              id={id(`off-${language}`)}
              label={
                language === 'ar'
                  ? texts.delivery.offMessageAr
                  : texts.delivery.offMessageEn
              }
              hint={texts.delivery.offMessageHint}
            >
              <textarea
                id={id(`off-${language}`)}
                lang={language}
                dir={language === 'ar' ? 'rtl' : 'ltr'}
                rows={3}
                maxLength={SETTINGS_LIMITS.message}
                value={draft.deliveryOffMessage[language]}
                onChange={(event) =>
                  setOffMessage(language, event.target.value)
                }
                aria-describedby={id(`off-${language}-hint`)}
                className={INPUT}
              />
            </Field>
          ))}
        </div>
      </section>

      <section aria-labelledby={id('rules-title')} className={SECTION}>
        <h2 id={id('rules-title')} className="text-lg font-bold">
          {texts.rules.title}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={id('minimum')} label={texts.rules.minimum}>
            <input
              id={id('minimum')}
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              dir="ltr"
              value={draft.minimumOrder}
              onChange={(event) => setField('minimumOrder', event.target.value)}
              className={NUMBER_INPUT}
            />
          </Field>
          <Field
            id={id('free-from')}
            label={texts.rules.freeFrom}
            hint={texts.rules.freeFromHint}
          >
            <input
              id={id('free-from')}
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              dir="ltr"
              value={draft.freeFrom}
              onChange={(event) => setField('freeFrom', event.target.value)}
              aria-describedby={id('free-from-hint')}
              className={NUMBER_INPUT}
            />
          </Field>
        </div>

        <fieldset className="space-y-3">
          <legend className="font-bold">{texts.rules.zones}</legend>
          <p className="text-sm text-muted">{texts.rules.zonesHint}</p>
          {draft.zones.map((zone, index) => {
            const number = index + 1
            return (
              <div
                key={index}
                role="group"
                aria-label={fillIn(texts.rules.zone, { number })}
                className="grid grid-cols-2 gap-3 rounded-xl border border-line p-3 md:grid-cols-[8rem_8rem_1fr_1fr_auto] md:items-start"
              >
                <Field id={id(`zone-${index}-km`)} label={texts.rules.maxKm}>
                  <input
                    id={id(`zone-${index}-km`)}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    dir="ltr"
                    value={zone.maxKm}
                    onChange={(event) =>
                      setRow('zones', index, 'maxKm', event.target.value)
                    }
                    className={NUMBER_INPUT}
                  />
                </Field>
                <Field id={id(`zone-${index}-fee`)} label={texts.rules.fee}>
                  <input
                    id={id(`zone-${index}-fee`)}
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    dir="ltr"
                    value={zone.fee}
                    onChange={(event) =>
                      setRow('zones', index, 'fee', event.target.value)
                    }
                    className={NUMBER_INPUT}
                  />
                </Field>
                <Field
                  id={id(`zone-${index}-time-ar`)}
                  label={texts.rules.timeAr}
                >
                  <input
                    id={id(`zone-${index}-time-ar`)}
                    lang="ar"
                    dir="rtl"
                    maxLength={SETTINGS_LIMITS.text}
                    value={zone.time_ar}
                    onChange={(event) =>
                      setRow('zones', index, 'time_ar', event.target.value)
                    }
                    className={INPUT}
                  />
                </Field>
                <Field
                  id={id(`zone-${index}-time-en`)}
                  label={texts.rules.timeEn}
                >
                  <input
                    id={id(`zone-${index}-time-en`)}
                    lang="en"
                    dir="ltr"
                    maxLength={SETTINGS_LIMITS.text}
                    value={zone.time_en}
                    onChange={(event) =>
                      setRow('zones', index, 'time_en', event.target.value)
                    }
                    className={INPUT}
                  />
                </Field>
                <button
                  type="button"
                  onClick={() => removeRow('zones', index)}
                  disabled={draft.zones.length === 1}
                  aria-label={fillIn(texts.rules.removeZone, { number })}
                  className={`${ICON_BUTTON} justify-self-end md:mt-6`}
                >
                  <CloseIcon className="size-5" />
                </button>
              </div>
            )
          })}
          {draft.zones.length < SETTINGS_LIMITS.zones && (
            <button
              type="button"
              onClick={addZone}
              className={`${BUTTON_OUTLINE} min-h-11 px-4`}
            >
              <PlusIcon className="size-5" />
              {texts.rules.addZone}
            </button>
          )}
        </fieldset>
      </section>

      <section aria-labelledby={id('hours-title')} className={SECTION}>
        <h2 id={id('hours-title')} className="text-lg font-bold">
          {texts.hours.title}
        </h2>
        <p className="text-sm text-muted">{texts.hours.hint}</p>
        {draft.hours.map((row, index) => {
          const number = index + 1
          return (
            <div
              key={index}
              role="group"
              aria-label={fillIn(texts.hours.row, { number })}
              className="grid grid-cols-2 gap-3 rounded-xl border border-line p-3 md:grid-cols-[1fr_1fr_1fr_1fr_auto] md:items-start"
            >
              {[
                ['days_ar', 'daysAr', 'ar'],
                ['days_en', 'daysEn', 'en'],
                ['time_ar', 'timeAr', 'ar'],
                ['time_en', 'timeEn', 'en'],
              ].map(([name, label, language]) => (
                <Field
                  key={name}
                  id={id(`hours-${index}-${name}`)}
                  label={texts.hours[label]}
                >
                  <input
                    id={id(`hours-${index}-${name}`)}
                    lang={language}
                    dir={language === 'ar' ? 'rtl' : 'ltr'}
                    maxLength={SETTINGS_LIMITS.text}
                    value={row[name]}
                    onChange={(event) =>
                      setRow('hours', index, name, event.target.value)
                    }
                    className={INPUT}
                  />
                </Field>
              ))}
              <button
                type="button"
                onClick={() => removeRow('hours', index)}
                disabled={draft.hours.length === 1}
                aria-label={fillIn(texts.hours.remove, { number })}
                className={`${ICON_BUTTON} col-span-2 justify-self-end md:col-span-1 md:mt-6`}
              >
                <CloseIcon className="size-5" />
              </button>
            </div>
          )
        })}
        {draft.hours.length < SETTINGS_LIMITS.hoursRows && (
          <button
            type="button"
            onClick={addHours}
            className={`${BUTTON_OUTLINE} min-h-11 px-4`}
          >
            <PlusIcon className="size-5" />
            {texts.hours.add}
          </button>
        )}
      </section>

      <div className="space-y-2">
        <button
          type="submit"
          disabled={isSaving}
          className={`${BUTTON_ACCENT} min-h-11 px-6`}
        >
          {isSaving ? texts.saving : texts.save}
        </button>
        <FormMessage error={message.error} done={message.done} />
      </div>
    </form>
  )
}

// The branch settings screen: delivery on or off, its fees, minimum and free-delivery amount,
// and the opening hours. An owner chooses the branch; a manager has theirs. The database applies
// what is saved to every new order (save_branch_settings and place_order), and the shop reads it
// when its pages open.
function SettingsScreen({ staff }) {
  const { t, localize } = useLanguage()
  const texts = t.admin.settings
  const isOwner = staff.role === 'owner'
  // null while loading, 'failed', or the list [{ id, settings, updatedAt }].
  const [rows, setRows] = useState(null)
  const [chosenId, setChosenId] = useState(store.branches[0].id)
  const branchId = isOwner ? chosenId : staff.branchId

  useEffect(() => {
    let isCurrent = true
    listBranchSettings()
      .then((list) => isCurrent && setRows(list ?? 'failed'))
      .catch(() => isCurrent && setRows('failed'))
    return () => {
      isCurrent = false
    }
  }, [])

  // What was just saved replaces the row, so choosing another branch and coming back shows it.
  function handleSaved(id, settings, updatedAt) {
    setRows((current) =>
      current.map((row) => (row.id === id ? { id, settings, updatedAt } : row)),
    )
  }

  const row = Array.isArray(rows)
    ? rows.find((item) => item.id === branchId)
    : null

  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 pt-6 pb-16">
      <h1 className="text-2xl font-bold">{texts.title}</h1>
      <p className="text-muted">{texts.intro}</p>

      {isOwner && (
        <div className="max-w-xs">
          <label htmlFor="settings-branch" className="text-sm font-bold">
            {texts.branch}
          </label>
          <select
            id="settings-branch"
            value={chosenId}
            onChange={(event) => setChosenId(event.target.value)}
            className={INPUT}
          >
            {store.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {localize(branch, 'district')}
              </option>
            ))}
          </select>
        </div>
      )}

      {rows === null && <p>{t.admin.loading}</p>}
      {(rows === 'failed' || (Array.isArray(rows) && !row)) && (
        <p role="alert">{texts.loadFailed}</p>
      )}
      {row && (
        <BranchSettingsForm
          key={row.id}
          branchId={row.id}
          initial={row.settings}
          onSaved={handleSaved}
        />
      )}
    </main>
  )
}

export default SettingsScreen
