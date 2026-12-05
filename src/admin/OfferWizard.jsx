import { useEffect, useMemo, useRef, useState } from 'react'
import { CheckIcon } from '../components/Icons.jsx'
import {
  BUTTON_ACCENT,
  BUTTON_MAIN,
  BUTTON_OUTLINE,
  TEXT_BUTTON,
} from '../components/styles.js'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { saveOffer } from '../lib/backend/admin.js'
import { countDays } from '../lib/calendar.js'
import { formatDate, formatDayName } from '../lib/offers.js'
import {
  OFFER_LIMITS,
  cleanOffer,
  findUnsoldItems,
  getSaudiToday,
  isSoldBy,
  validateOffer,
} from '../lib/offerSettings.js'
import { fillIn } from '../lib/text.js'
import DayRangePicker from './DayRangePicker.jsx'
import Field from './Field.jsx'
import { INPUT } from './fields.js'
import MessageArea from './MessageArea.jsx'
import OfferImageField from './OfferImageField.jsx'
import OfferPreview from './OfferPreview.jsx'
import ProductPicker from './ProductPicker.jsx'

const STEPS = ['name', 'products', 'days', 'branches', 'preview']
const BRANCH_IDS = store.branches.map((branch) => branch.id)
const CARD_LOOK =
  'space-y-5 rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-line sm:p-5'

// Making or changing an offer in five short steps, like a phone app: (1) its name, details and
// picture, (2) its products, (3) its days on a calendar, (4) its branches, (5) a preview of how
// the shop will show it, and then Publish. English texts are optional and can be written later.
// The wizard keeps its own draft from `initial` (the screen gives it a new key for each offer).
// Everything is checked here first (validateOffer) and again by the database. onSaved(message)
// tells the screen it was saved; onCancel() that the person left.
function OfferWizard({ initial, staff, catalog, onSaved, onCancel }) {
  const { t, localize } = useLanguage()
  const texts = t.admin.wizard
  const isOwner = staff.role === 'owner'
  const isEditing = Boolean(initial.id)
  const today = getSaudiToday()
  const [draft, setDraft] = useState(initial)
  const [step, setStep] = useState(0)
  // The furthest step reached: the numbers up to it can be tapped. A saved offer can go anywhere.
  const [reached, setReached] = useState(isEditing ? STEPS.length - 1 : 0)
  const [isBusy, setIsBusy] = useState(false)
  const [isLeaving, setIsLeaving] = useState(false)
  const [message, setMessage] = useState(null)
  const [isEnglishOpen, setIsEnglishOpen] = useState(
    Boolean(initial.titleEn || initial.detailsEn),
  )
  const headingRef = useRef(null)

  // Each new step starts at its heading, for a screen reader and for the eye.
  useEffect(() => {
    headingRef.current?.focus()
    headingRef.current?.scrollIntoView({ block: 'start' })
  }, [step])

  function setField(name, value) {
    setDraft((current) => ({ ...current, [name]: value }))
    setMessage(null)
  }

  // The offer's branches: null is every branch. A manager's is always their own branch.
  const branchIds = isOwner ? draft.branchIds : [staff.branchId]
  const isAllBranches = branchIds === null
  const priceBranchIds = branchIds ?? BRANCH_IDS

  // The products these branches sell: the picker offers nothing else.
  const scopeKey = isAllBranches ? 'all' : branchIds.join(' ')
  const candidates = useMemo(
    () =>
      catalog.products.filter((product) =>
        isSoldBy(
          product,
          scopeKey === 'all' ? null : scopeKey.split(' '),
          BRANCH_IDS,
        ),
      ),
    [catalog.products, scopeKey],
  )
  const chosenProducts = draft.items
    .map((code) => catalog.byCode.get(code))
    .filter(Boolean)
  // Products chosen for other branches before the branches changed. Nothing is said before at
  // least one branch is chosen: with none, every product would look "not sold".
  const hasBranch = !isOwner || isAllBranches || branchIds.length > 0
  const unsold =
    catalog.status === 'ready' && hasBranch
      ? findUnsoldItems(draft.items, catalog.byCode, branchIds, BRANCH_IDS)
      : []

  // The problem with a step as a sentence, or null.
  function problemWith(index) {
    if (index === 0 && draft.titleAr.trim() === '') return texts.errors.noTitle
    if (index === 3) {
      if (isOwner && !isAllBranches && branchIds.length === 0) {
        return texts.errors.noBranch
      }
      if (unsold.length > 0) return texts.errors.unsold
    }
    return null
  }

  // Goes to a step; going forward checks the steps on the way, and stops at the first problem.
  function goTo(target) {
    if (target > step) {
      for (let index = step; index < target; index += 1) {
        const problem = problemWith(index)
        if (problem) {
          setStep(index)
          setMessage({ tone: 'error', text: problem })
          return
        }
      }
    }
    setStep(target)
    setReached((current) => Math.max(current, target))
    setMessage(null)
  }

  function toggleBranch(id) {
    const current = draft.branchIds ?? []
    setField(
      'branchIds',
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    )
  }

  function removeUnsold() {
    setField(
      'items',
      draft.items.filter((code) => !unsold.includes(code)),
    )
  }

  // Publish (shows to customers on its days) or save without publishing (stays hidden).
  async function save(isPublished) {
    for (let index = 0; index < STEPS.length - 1; index += 1) {
      const problem = problemWith(index)
      if (problem) {
        setStep(index)
        setMessage({ tone: 'error', text: problem })
        return
      }
    }
    const offer = { ...draft, branchIds, active: isPublished }
    const problem = validateOffer(offer, BRANCH_IDS)
    if (problem) {
      setMessage({ tone: 'error', text: t.admin.errors[problem] })
      return
    }
    setIsBusy(true)
    const result = await saveOffer(cleanOffer(offer))
    setIsBusy(false)
    if (!result.ok) {
      setMessage({
        tone: 'error',
        text: t.admin.errors[result.code] ?? t.admin.errors.unknown,
      })
      return
    }
    // A published offer that starts later says from which day customers will see it.
    const startsLater = isPublished && draft.startsOn > today
    onSaved({
      tone: 'done',
      text: fillIn(
        !isPublished
          ? texts.savedHidden
          : startsLater
            ? texts.publishedLater
            : texts.published,
        {
          title: draft.titleAr.trim(),
          day: formatDayName(draft.startsOn, t.dateLocale),
        },
      ),
    })
  }

  const hasChanges = JSON.stringify(draft) !== JSON.stringify(initial)

  // Closing the tab or going back with unsaved changes: the browser asks first.
  useEffect(() => {
    if (!hasChanges) return undefined
    const ask = (event) => event.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [hasChanges])

  function leave() {
    // Nothing changed: leave at once. Otherwise ask, so a stray tap loses nothing.
    if (hasChanges) setIsLeaving(true)
    else onCancel()
  }

  const branchName = (id) => {
    const branch = store.branches.find((item) => item.id === id)
    return branch ? localize(branch, 'district') : id
  }
  const branchesText = isAllBranches
    ? t.admin.offers.allBranches
    : branchIds.map(branchName).join('، ')
  const isLast = step === STEPS.length - 1

  return (
    <section aria-labelledby="wizard-title" className="space-y-5">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="wizard-title" className="text-xl font-bold">
            {isEditing ? texts.editTitle : texts.newTitle}
          </h2>
          <button type="button" onClick={leave} className={TEXT_BUTTON}>
            {texts.leave}
          </button>
        </div>
        {isLeaving && (
          <div
            role="alertdialog"
            aria-label={texts.leaveQuestion}
            className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3"
          >
            <p className="flex-1 font-bold">{texts.leaveQuestion}</p>
            <button
              type="button"
              onClick={onCancel}
              className={`${BUTTON_MAIN} min-h-11 px-5`}
            >
              {texts.leaveYes}
            </button>
            <button
              type="button"
              onClick={() => setIsLeaving(false)}
              className={`${BUTTON_OUTLINE} min-h-11 px-5`}
            >
              {texts.leaveNo}
            </button>
          </div>
        )}
        <ol aria-label={texts.stepsLabel} className="flex items-center gap-2">
          {STEPS.map((name, index) => {
            const isCurrent = index === step
            const isDone = index < step || (index <= reached && !isCurrent)
            return (
              <li key={name}>
                <button
                  type="button"
                  onClick={() => goTo(index)}
                  disabled={index > reached}
                  aria-current={isCurrent ? 'step' : undefined}
                  aria-label={fillIn(texts.stepLabel, {
                    number: index + 1,
                    name: texts.steps[name],
                  })}
                  className={`flex size-11 items-center justify-center rounded-full border font-bold transition duration-150 ease-out disabled:cursor-not-allowed disabled:opacity-50 motion-safe:active:not-disabled:scale-90 ${
                    isCurrent
                      ? 'border-main bg-main text-on-main'
                      : 'border-main-ink bg-surface text-main-ink hover:not-disabled:bg-main-soft'
                  }`}
                >
                  {isDone && !isCurrent ? (
                    <CheckIcon className="size-5" />
                  ) : (
                    index + 1
                  )}
                </button>
              </li>
            )
          })}
        </ol>
        <p aria-live="polite" className="font-bold text-main-ink">
          {fillIn(texts.progress, {
            current: step + 1,
            total: STEPS.length,
            name: texts.steps[STEPS[step]],
          })}
        </p>
      </header>

      <div className={CARD_LOOK}>
        <h3
          ref={headingRef}
          tabIndex={-1}
          className="text-lg font-bold outline-none"
        >
          {texts.headings[STEPS[step]]}
        </h3>

        {step === 0 && (
          <div className="space-y-5">
            <Field
              id="offer-title-ar"
              label={texts.name.title}
              hint={texts.name.titleHint}
            >
              <input
                id="offer-title-ar"
                lang="ar"
                dir="rtl"
                maxLength={OFFER_LIMITS.title}
                value={draft.titleAr}
                onChange={(event) => setField('titleAr', event.target.value)}
                placeholder={texts.name.titlePlaceholder}
                aria-describedby="offer-title-ar-hint"
                className={`${INPUT} text-lg`}
              />
            </Field>
            <Field
              id="offer-details-ar"
              label={texts.name.details}
              hint={texts.name.detailsHint}
            >
              <textarea
                id="offer-details-ar"
                lang="ar"
                dir="rtl"
                rows={2}
                maxLength={OFFER_LIMITS.details}
                value={draft.detailsAr}
                onChange={(event) => setField('detailsAr', event.target.value)}
                placeholder={texts.name.detailsPlaceholder}
                aria-describedby="offer-details-ar-hint"
                className={INPUT}
              />
            </Field>
            <OfferImageField
              staff={staff}
              image={draft.image}
              onChange={(path) => setField('image', path)}
            />
            <details
              open={isEnglishOpen}
              onToggle={(event) => setIsEnglishOpen(event.currentTarget.open)}
              className="rounded-xl border border-line p-3"
            >
              <summary className="min-h-11 cursor-pointer py-2 font-bold">
                {texts.name.english}
              </summary>
              <div className="space-y-4 pt-2">
                <p className="text-sm text-muted">{texts.name.englishHint}</p>
                <Field id="offer-title-en" label={texts.name.titleEn}>
                  <input
                    id="offer-title-en"
                    lang="en"
                    dir="ltr"
                    maxLength={OFFER_LIMITS.title}
                    value={draft.titleEn}
                    onChange={(event) =>
                      setField('titleEn', event.target.value)
                    }
                    className={INPUT}
                  />
                </Field>
                <Field id="offer-details-en" label={texts.name.detailsEn}>
                  <textarea
                    id="offer-details-en"
                    lang="en"
                    dir="ltr"
                    rows={2}
                    maxLength={OFFER_LIMITS.details}
                    value={draft.detailsEn}
                    onChange={(event) =>
                      setField('detailsEn', event.target.value)
                    }
                    className={INPUT}
                  />
                </Field>
              </div>
            </details>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <p className="text-muted">{texts.products.intro}</p>
            <ProductPicker
              idPrefix="offer"
              catalog={catalog}
              candidates={candidates}
              codes={draft.items}
              onChange={(items) => setField('items', items)}
              max={OFFER_LIMITS.items}
              priceBranchIds={priceBranchIds}
            />
            {draft.items.length === 0 && (
              <p className="rounded-xl border border-line p-3 text-sm">
                {texts.products.none}
              </p>
            )}
          </div>
        )}

        {step === 2 && (
          <DayRangePicker
            startsOn={draft.startsOn}
            endsOn={draft.endsOn}
            today={today}
            onChange={(startsOn, endsOn) => {
              setDraft((current) => ({ ...current, startsOn, endsOn }))
              setMessage(null)
            }}
          />
        )}

        {step === 3 && (
          <fieldset className="space-y-3">
            <legend className="sr-only">{texts.headings.branches}</legend>
            {isOwner ? (
              <>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-line p-3">
                  <input
                    type="radio"
                    name="offer-scope"
                    checked={isAllBranches}
                    onChange={() => setField('branchIds', null)}
                    className="size-5 accent-main-ink"
                  />
                  <span className="font-bold">{texts.branches.all}</span>
                </label>
                <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-line p-3">
                  <input
                    type="radio"
                    name="offer-scope"
                    checked={!isAllBranches}
                    onChange={() => setField('branchIds', [])}
                    className="size-5 accent-main-ink"
                  />
                  <span className="font-bold">{texts.branches.chosen}</span>
                </label>
                {!isAllBranches && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {store.branches.map((branch) => (
                      <label
                        key={branch.id}
                        className="flex min-h-11 cursor-pointer items-center gap-3 rounded-xl border border-line p-3"
                      >
                        <input
                          type="checkbox"
                          checked={branchIds.includes(branch.id)}
                          onChange={() => toggleBranch(branch.id)}
                          className="size-5 accent-main-ink"
                        />
                        {localize(branch, 'district')}
                      </label>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <p className="rounded-xl bg-main-soft p-4 font-bold text-main-ink">
                {fillIn(texts.branches.own, {
                  branch: branchName(staff.branchId),
                })}
              </p>
            )}
            {unsold.length > 0 && (
              <div
                role="alert"
                className="space-y-3 rounded-xl border border-line p-4"
              >
                <p className="font-bold">
                  {fillIn(texts.branches.unsold, { count: unsold.length })}
                </p>
                <ul className="list-disc ps-5 text-sm">
                  {unsold.slice(0, 5).map((code) => (
                    <li key={code}>
                      <bdi>{catalog.byCode.get(code)?.name ?? code}</bdi>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={removeUnsold}
                  className={`${BUTTON_OUTLINE} min-h-11 px-5`}
                >
                  {texts.branches.removeUnsold}
                </button>
              </div>
            )}
          </fieldset>
        )}

        {isLast && (
          <div className="space-y-5">
            <dl className="grid gap-3 rounded-xl bg-main-soft p-4 sm:grid-cols-2">
              <div>
                <dt className="text-sm text-muted">{texts.summary.name}</dt>
                <dd className="font-bold">
                  <bdi>{draft.titleAr.trim()}</bdi>
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted">{texts.summary.days}</dt>
                <dd className="font-bold">
                  {fillIn(texts.summary.range, {
                    from: formatDate(draft.startsOn, t.dateLocale),
                    to: formatDate(draft.endsOn, t.dateLocale),
                    count: countDays(draft.startsOn, draft.endsOn),
                  })}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-muted">{texts.summary.branches}</dt>
                <dd className="font-bold">{branchesText}</dd>
              </div>
              <div>
                <dt className="text-sm text-muted">{texts.summary.products}</dt>
                <dd className="font-bold">{draft.items.length}</dd>
              </div>
            </dl>
            <OfferPreview
              offer={draft}
              products={chosenProducts}
              priceBranchIds={priceBranchIds}
            />
            <p className="text-sm text-muted">{texts.publishHint}</p>
          </div>
        )}
      </div>

      <MessageArea message={message} />

      {/* The panel's bottom bar is hidden while the steps are open, so this one sits at the bottom. */}
      <div className="sticky bottom-0 z-20 -mx-4 border-t border-line bg-canvas/95 px-4 py-3 backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          {step > 0 && (
            <button
              type="button"
              onClick={() => goTo(step - 1)}
              disabled={isBusy}
              className={`${BUTTON_OUTLINE} min-h-12 px-6 ${isLast ? 'flex-1 sm:flex-none' : ''}`}
            >
              {texts.back}
            </button>
          )}
          {!isLast && (
            <button
              type="button"
              onClick={() => goTo(step + 1)}
              className={`${BUTTON_MAIN} ms-auto min-h-12 flex-1 px-8 text-lg font-bold sm:flex-none`}
            >
              {texts.next}
            </button>
          )}
          {isLast && (
            <>
              <button
                type="button"
                onClick={() => save(false)}
                disabled={isBusy}
                className={`${BUTTON_OUTLINE} min-h-12 flex-1 px-5 sm:flex-none`}
              >
                {texts.saveHidden}
              </button>
              <button
                type="button"
                onClick={() => save(true)}
                disabled={isBusy}
                className={`${BUTTON_ACCENT} order-first min-h-12 basis-full px-8 text-lg sm:order-none sm:ms-auto sm:basis-auto`}
              >
                {isBusy ? texts.saving : texts.publish}
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  )
}

export default OfferWizard
