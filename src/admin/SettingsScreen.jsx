import { useEffect, useState } from 'react'
import { CloseIcon, PlusIcon } from '../components/Icons.jsx'
import { BUTTON_ACCENT, BUTTON_OUTLINE } from '../components/styles.js'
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
import Field from './Field.jsx'
import { INPUT } from './fields.js'
import MessageArea from './MessageArea.jsx'

const SECTION =
  'space-y-4 rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-line'
// A number box: always left to right (digits and the minus sign keep their order in Arabic).
const NUMBER_INPUT = `${INPUT} rtl:text-end`

// The English texts of a row, folded away: most managers write Arabic only, and the English page
// needs them rarely. It opens by itself when one of them is empty, so what is missing is seen.
function EnglishPart({ isMissing, children }) {
  const { t } = useLanguage()
  return (
    <details
      open={isMissing || undefined}
      className="rounded-xl border border-line px-3"
    >
      <summary className="min-h-11 cursor-pointer py-2 font-bold">
        {t.admin.settings.english}
      </summary>
      <div className="space-y-3 pb-3">{children}</div>
    </details>
  )
}

// One branch's settings as a form. It starts from `initial` and keeps its own draft: the screen
// gives it a new key when another branch is chosen, so the draft never has to be reset by hand.
// Everything is checked here first (validateBranchSettings), and again by the database. Saving
// says so and can be undone; "Discard changes" goes back to what is saved.
function BranchSettingsForm({ branchId, initial, onSaved, onDirtyChange }) {
  const { t } = useLanguage()
  const texts = t.admin.settings
  const [draft, setDraft] = useState(() => settingsToDraft(initial))
  const [isSaving, setIsSaving] = useState(false)
  const [message, setMessage] = useState(null)
  const isDirty =
    JSON.stringify(draft) !== JSON.stringify(settingsToDraft(initial))

  useEffect(() => {
    onDirtyChange(isDirty)
  }, [isDirty, onDirtyChange])

  // Any edit clears the last message, so "Saved" never stays beside unsaved changes.
  function change(update) {
    setDraft((current) => update(current))
    setMessage(null)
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

  // Saves settings (the draft, or the ones before for "Undo") and says what happened.
  async function persist(settings, makeMessage) {
    const problem = validateBranchSettings(settings)
    if (problem) {
      setMessage({ tone: 'error', text: t.admin.errors[problem] })
      return null
    }
    setIsSaving(true)
    const cleaned = cleanBranchSettings(settings)
    const result = await saveBranchSettings(branchId, cleaned)
    setIsSaving(false)
    if (!result.ok) {
      setMessage({
        tone: 'error',
        text: t.admin.errors[result.code] ?? t.admin.errors.unknown,
      })
      return null
    }
    onSaved(branchId, cleaned, result.updatedAt)
    setMessage(makeMessage())
    return cleaned
  }

  async function handleSave() {
    const before = initial
    await persist(draftToSettings(draft), () => ({
      tone: 'done',
      text: texts.saved,
      action: {
        label: texts.undo,
        onClick: async () => {
          const restored = await persist(before, () => ({
            tone: 'done',
            text: texts.undone,
          }))
          if (restored) setDraft(settingsToDraft(restored))
        },
      },
    }))
  }

  const id = (name) => `${branchId}-${name}`

  return (
    <div className="space-y-5">
      <section aria-labelledby={id('delivery-title')} className={SECTION}>
        <h2 id={id('delivery-title')} className="text-lg font-bold">
          {texts.delivery.title}
        </h2>
        <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-xl border border-line p-3">
          <input
            type="checkbox"
            checked={draft.delivers}
            onChange={(event) => setField('delivers', event.target.checked)}
            aria-describedby={id('delivers-state')}
            className="size-7 shrink-0 accent-main-ink"
          />
          <span>
            <span className="block font-bold">{texts.delivery.delivers}</span>
            <span
              id={id('delivers-state')}
              className="block text-sm text-muted"
            >
              {draft.delivers
                ? texts.delivery.stateOn
                : texts.delivery.stateOff}
            </span>
          </span>
        </label>
        {!draft.delivers && (
          <div className="space-y-3">
            <Field
              id={id('off-ar')}
              label={texts.delivery.offMessageAr}
              hint={texts.delivery.offMessageHint}
            >
              <textarea
                id={id('off-ar')}
                lang="ar"
                dir="rtl"
                rows={3}
                maxLength={SETTINGS_LIMITS.message}
                value={draft.deliveryOffMessage.ar}
                onChange={(event) => setOffMessage('ar', event.target.value)}
                aria-describedby={id('off-ar-hint')}
                className={INPUT}
              />
            </Field>
            <EnglishPart isMissing={false}>
              <Field id={id('off-en')} label={texts.delivery.offMessageEn}>
                <textarea
                  id={id('off-en')}
                  lang="en"
                  dir="ltr"
                  rows={3}
                  maxLength={SETTINGS_LIMITS.message}
                  value={draft.deliveryOffMessage.en}
                  onChange={(event) => setOffMessage('en', event.target.value)}
                  className={INPUT}
                />
              </Field>
            </EnglishPart>
          </div>
        )}
      </section>

      <section aria-labelledby={id('rules-title')} className={SECTION}>
        <h2 id={id('rules-title')} className="text-lg font-bold">
          {texts.rules.title}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            id={id('minimum')}
            label={texts.rules.minimum}
            hint={texts.rules.minimumHint}
          >
            <input
              id={id('minimum')}
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              dir="ltr"
              value={draft.minimumOrder}
              onChange={(event) => setField('minimumOrder', event.target.value)}
              aria-describedby={id('minimum-hint')}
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
                className="space-y-3 rounded-xl border border-line p-3"
              >
                <p className="font-bold">
                  {fillIn(texts.rules.zone, { number })}
                </p>
                <div className="grid grid-cols-2 gap-3">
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
                </div>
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
                <EnglishPart isMissing={zone.time_en.trim() === ''}>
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
                </EnglishPart>
                <button
                  type="button"
                  onClick={() => removeRow('zones', index)}
                  disabled={draft.zones.length === 1}
                  aria-label={fillIn(texts.rules.removeZone, { number })}
                  className={`${BUTTON_OUTLINE} min-h-11 px-4`}
                >
                  <CloseIcon className="size-5" />
                  {texts.rules.removeZoneShort}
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
              className="space-y-3 rounded-xl border border-line p-3"
            >
              <p className="font-bold">{fillIn(texts.hours.row, { number })}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  id={id(`hours-${index}-days_ar`)}
                  label={texts.hours.daysAr}
                >
                  <input
                    id={id(`hours-${index}-days_ar`)}
                    lang="ar"
                    dir="rtl"
                    maxLength={SETTINGS_LIMITS.text}
                    value={row.days_ar}
                    onChange={(event) =>
                      setRow('hours', index, 'days_ar', event.target.value)
                    }
                    className={INPUT}
                  />
                </Field>
                <Field
                  id={id(`hours-${index}-time_ar`)}
                  label={texts.hours.timeAr}
                >
                  <input
                    id={id(`hours-${index}-time_ar`)}
                    lang="ar"
                    dir="rtl"
                    maxLength={SETTINGS_LIMITS.text}
                    value={row.time_ar}
                    onChange={(event) =>
                      setRow('hours', index, 'time_ar', event.target.value)
                    }
                    className={INPUT}
                  />
                </Field>
              </div>
              <EnglishPart
                isMissing={
                  row.days_en.trim() === '' || row.time_en.trim() === ''
                }
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    id={id(`hours-${index}-days_en`)}
                    label={texts.hours.daysEn}
                  >
                    <input
                      id={id(`hours-${index}-days_en`)}
                      lang="en"
                      dir="ltr"
                      maxLength={SETTINGS_LIMITS.text}
                      value={row.days_en}
                      onChange={(event) =>
                        setRow('hours', index, 'days_en', event.target.value)
                      }
                      className={INPUT}
                    />
                  </Field>
                  <Field
                    id={id(`hours-${index}-time_en`)}
                    label={texts.hours.timeEn}
                  >
                    <input
                      id={id(`hours-${index}-time_en`)}
                      lang="en"
                      dir="ltr"
                      maxLength={SETTINGS_LIMITS.text}
                      value={row.time_en}
                      onChange={(event) =>
                        setRow('hours', index, 'time_en', event.target.value)
                      }
                      className={INPUT}
                    />
                  </Field>
                </div>
              </EnglishPart>
              <button
                type="button"
                onClick={() => removeRow('hours', index)}
                disabled={draft.hours.length === 1}
                aria-label={fillIn(texts.hours.remove, { number })}
                className={`${BUTTON_OUTLINE} min-h-11 px-4`}
              >
                <CloseIcon className="size-5" />
                {texts.hours.removeShort}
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

      <MessageArea message={message} />

      {/* On a phone the bottom bar of the panel is 4rem tall, so this one sits above it. */}
      <div className="sticky bottom-16 z-20 -mx-4 border-t border-line bg-canvas/95 px-4 py-3 backdrop-blur md:bottom-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="min-w-0 flex-1 text-sm font-bold">
            {isDirty ? texts.unsaved : texts.nothingToSave}
          </p>
          {isDirty && (
            <button
              type="button"
              onClick={() => {
                setDraft(settingsToDraft(initial))
                setMessage(null)
              }}
              className={`${BUTTON_OUTLINE} min-h-12 px-5`}
            >
              {texts.discard}
            </button>
          )}
          <button
            type="button"
            onClick={handleSave}
            disabled={isSaving || !isDirty}
            className={`${BUTTON_ACCENT} min-h-12 px-8 text-lg`}
          >
            {isSaving ? texts.saving : texts.save}
          </button>
        </div>
      </div>
    </div>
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
  // Whether the form has changes that are not saved: the owner may not switch branch meanwhile.
  const [isDirty, setIsDirty] = useState(false)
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
          <label htmlFor="settings-branch" className="font-bold">
            {texts.branch}
          </label>
          <select
            id="settings-branch"
            value={chosenId}
            onChange={(event) => setChosenId(event.target.value)}
            disabled={isDirty}
            aria-describedby="settings-branch-hint"
            className={`${INPUT} min-h-12`}
          >
            {store.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {localize(branch, 'district')}
              </option>
            ))}
          </select>
          {isDirty && (
            <p id="settings-branch-hint" className="mt-1 text-sm text-muted">
              {texts.branchLocked}
            </p>
          )}
        </div>
      )}

      {rows === null && <p>{t.admin.loading}</p>}
      {(rows === 'failed' || (Array.isArray(rows) && !row)) && (
        <p role="alert" className="font-bold">
          {texts.loadFailed}
        </p>
      )}
      {row && (
        <BranchSettingsForm
          key={row.id}
          branchId={row.id}
          initial={row.settings}
          onSaved={handleSaved}
          onDirtyChange={setIsDirty}
        />
      )}
    </main>
  )
}

export default SettingsScreen
