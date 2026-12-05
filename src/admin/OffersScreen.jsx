import { useEffect, useMemo, useState } from 'react'
import {
  CheckIcon,
  ClockIcon,
  CloseIcon,
  PauseIcon,
  PlusIcon,
  TagIcon,
} from '../components/Icons.jsx'
import {
  BUTTON_ACCENT,
  BUTTON_OUTLINE,
  TEXT_BUTTON,
} from '../components/styles.js'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { deleteOffer, listOffers, saveOffer } from '../lib/backend/admin.js'
import { formatDate } from '../lib/offers.js'
import {
  OFFER_LIMITS,
  canEditOffer,
  cleanOffer,
  emptyOffer,
  getOfferStatus,
  getSaudiToday,
  isSoldBy,
  sortOffersForPanel,
  validateOffer,
} from '../lib/offerSettings.js'
import { fillIn } from '../lib/text.js'
import { INPUT } from './fields.js'
import { FormMessage } from './LoginScreen.jsx'
import ProductChooser from './ProductChooser.jsx'
import { useCatalog } from './useCatalog.js'

const SECTION =
  'space-y-4 rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-line'
const BRANCH_IDS = store.branches.map((branch) => branch.id)

// Each status has an icon and a word, so colour never carries the meaning alone.
const STATUS_LOOKS = {
  running: { Icon: CheckIcon, className: 'bg-main-soft text-main-ink' },
  scheduled: {
    Icon: ClockIcon,
    className: 'bg-canvas text-ink ring-1 ring-line',
  },
  paused: { Icon: PauseIcon, className: 'bg-canvas text-ink ring-1 ring-line' },
  ended: {
    Icon: CloseIcon,
    className: 'bg-canvas text-muted ring-1 ring-line',
  },
}

function OfferStatusBadge({ status }) {
  const { t } = useLanguage()
  const { Icon, className } = STATUS_LOOKS[status]
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-sm font-bold whitespace-nowrap ${className}`}
    >
      <Icon className="size-4 shrink-0" />
      {t.admin.offers.status[status]}
    </span>
  )
}

// A labelled box, like the settings screen's.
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

// One offer as a form: the texts, the days, the branches and the products. It keeps its own draft
// from `initial`; the screen gives it a new key for each offer, so the draft never needs
// resetting by hand. Everything is checked here first (validateOffer), and again by the database,
// which also checks that each product is sold by the offer's branches.
function OfferForm({ initial, staff, catalog, onDone, onClose }) {
  const { t, localize } = useLanguage()
  const texts = t.admin.offers.form
  const isOwner = staff.role === 'owner'
  const [draft, setDraft] = useState(initial)
  const [isBusy, setIsBusy] = useState(false)
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false)
  const [error, setError] = useState(null)

  function setField(name, value) {
    setDraft((current) => ({ ...current, [name]: value }))
    setError(null)
  }

  // The scope: null is every branch. A manager's is always their own branch.
  const branchIds = isOwner ? draft.branchIds : [staff.branchId]
  const isAllBranches = branchIds === null

  function toggleBranch(id) {
    const current = draft.branchIds ?? []
    setField(
      'branchIds',
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id],
    )
  }

  // The products this offer's branches sell (the picker offers nothing else).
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
  const priceBranchIds = isAllBranches ? BRANCH_IDS : branchIds

  async function handleSubmit(event) {
    event.preventDefault()
    const offer = { ...draft, branchIds }
    const problem = validateOffer(offer, BRANCH_IDS)
    if (problem) {
      setError(t.admin.errors[problem])
      return
    }
    setIsBusy(true)
    const result = await saveOffer(cleanOffer(offer))
    setIsBusy(false)
    if (!result.ok) {
      setError(t.admin.errors[result.code] ?? t.admin.errors.unknown)
      return
    }
    onDone(texts.saved)
  }

  async function handleDelete() {
    setIsBusy(true)
    const result = await deleteOffer(draft.id)
    setIsBusy(false)
    if (!result.ok) {
      setIsConfirmingDelete(false)
      setError(t.admin.errors[result.code] ?? t.admin.errors.unknown)
      return
    }
    onDone(texts.deleted)
  }

  const ownBranch = store.branches.find(
    (branch) => branch.id === staff.branchId,
  )

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      aria-label={draft.id ? texts.editTitle : texts.newTitle}
      className="space-y-5"
    >
      <section className={SECTION}>
        <h2 className="text-lg font-bold">
          {draft.id ? texts.editTitle : texts.newTitle}
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Field id="offer-title-ar" label={texts.titleAr}>
            <input
              id="offer-title-ar"
              lang="ar"
              dir="rtl"
              maxLength={OFFER_LIMITS.title}
              value={draft.titleAr}
              onChange={(event) => setField('titleAr', event.target.value)}
              className={INPUT}
            />
          </Field>
          <Field id="offer-title-en" label={texts.titleEn}>
            <input
              id="offer-title-en"
              lang="en"
              dir="ltr"
              maxLength={OFFER_LIMITS.title}
              value={draft.titleEn}
              onChange={(event) => setField('titleEn', event.target.value)}
              className={INPUT}
            />
          </Field>
          <Field id="offer-details-ar" label={texts.detailsAr}>
            <textarea
              id="offer-details-ar"
              lang="ar"
              dir="rtl"
              rows={3}
              maxLength={OFFER_LIMITS.details}
              value={draft.detailsAr}
              onChange={(event) => setField('detailsAr', event.target.value)}
              className={INPUT}
            />
          </Field>
          <Field id="offer-details-en" label={texts.detailsEn}>
            <textarea
              id="offer-details-en"
              lang="en"
              dir="ltr"
              rows={3}
              maxLength={OFFER_LIMITS.details}
              value={draft.detailsEn}
              onChange={(event) => setField('detailsEn', event.target.value)}
              className={INPUT}
            />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="offer-starts-on" label={texts.startsOn}>
            <input
              id="offer-starts-on"
              type="date"
              dir="ltr"
              value={draft.startsOn}
              onChange={(event) => setField('startsOn', event.target.value)}
              aria-describedby="offer-ends-on-hint"
              className={`${INPUT} rtl:text-end`}
            />
          </Field>
          <Field id="offer-ends-on" label={texts.endsOn} hint={texts.datesHint}>
            <input
              id="offer-ends-on"
              type="date"
              dir="ltr"
              value={draft.endsOn}
              onChange={(event) => setField('endsOn', event.target.value)}
              aria-describedby="offer-ends-on-hint"
              className={`${INPUT} rtl:text-end`}
            />
          </Field>
        </div>

        <fieldset className="space-y-2">
          <legend className="font-bold">{texts.branches}</legend>
          {isOwner ? (
            <>
              <label className="flex min-h-11 cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="offer-scope"
                  checked={isAllBranches}
                  onChange={() => setField('branchIds', null)}
                  className="size-5 accent-main-ink"
                />
                {texts.allBranches}
              </label>
              <label className="flex min-h-11 cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="offer-scope"
                  checked={!isAllBranches}
                  onChange={() => setField('branchIds', [])}
                  className="size-5 accent-main-ink"
                />
                {texts.chosenBranches}
              </label>
              {!isAllBranches && (
                <div className="flex flex-wrap gap-x-5">
                  {store.branches.map((branch) => (
                    <label
                      key={branch.id}
                      className="flex min-h-11 cursor-pointer items-center gap-2"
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
            <p>
              {fillIn(texts.ownBranch, {
                branch: ownBranch ? localize(ownBranch, 'district') : '',
              })}
            </p>
          )}
        </fieldset>

        <div>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 font-bold">
            <input
              type="checkbox"
              checked={draft.active}
              onChange={(event) => setField('active', event.target.checked)}
              aria-describedby="offer-active-hint"
              className="size-5 accent-main-ink"
            />
            {texts.active}
          </label>
          <p id="offer-active-hint" className="text-sm text-muted">
            {texts.activeHint}
          </p>
        </div>
      </section>

      <section aria-labelledby="offer-products-title" className={SECTION}>
        <h2 id="offer-products-title" className="text-lg font-bold">
          {texts.products}
        </h2>
        {draft.items.length === 0 && (
          <p className="text-sm text-muted">{texts.noProducts}</p>
        )}
        <ProductChooser
          idPrefix="offer"
          catalog={catalog}
          candidates={candidates}
          codes={draft.items}
          onChange={(items) => setField('items', items)}
          max={OFFER_LIMITS.items}
          priceBranchIds={priceBranchIds}
        />
      </section>

      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={isBusy}
            className={`${BUTTON_ACCENT} min-h-11 px-6`}
          >
            {isBusy ? texts.saving : texts.save}
          </button>
          <button
            type="button"
            onClick={onClose}
            className={`${BUTTON_OUTLINE} min-h-11 px-5`}
          >
            {texts.close}
          </button>
          {draft.id && !isConfirmingDelete && (
            <button
              type="button"
              onClick={() => setIsConfirmingDelete(true)}
              className={TEXT_BUTTON}
            >
              {texts.delete}
            </button>
          )}
        </div>
        {isConfirmingDelete && (
          <div
            role="alertdialog"
            aria-label={texts.confirmDelete}
            className="flex flex-wrap items-center gap-3 rounded-xl border border-line p-3"
          >
            <p className="font-bold">{texts.confirmDelete}</p>
            <button
              type="button"
              onClick={handleDelete}
              disabled={isBusy}
              className={`${BUTTON_ACCENT} min-h-11 px-5`}
            >
              {texts.confirmYes}
            </button>
            <button
              type="button"
              onClick={() => setIsConfirmingDelete(false)}
              className={`${BUTTON_OUTLINE} min-h-11 px-5`}
            >
              {texts.confirmNo}
            </button>
          </div>
        )}
        <FormMessage error={error} done={null} />
      </div>
    </form>
  )
}

// The offers screen: every offer with where it stands today (running, scheduled, paused or ended),
// "New offer", and the form to make or change one. An owner changes any offer; a manager only the
// offers of their own branch alone (the database decides again). Offers have no special prices: each
// lists products at their usual price.
function OffersScreen({ staff }) {
  const { t, localize } = useLanguage()
  const texts = t.admin.offers
  const catalog = useCatalog()
  // null while loading, 'failed', or the list of offers.
  const [offers, setOffers] = useState(null)
  // null (the list), or { key, offer }: the form, for a new offer or a changed one.
  const [editing, setEditing] = useState(null)
  const [notice, setNotice] = useState(null)
  const today = getSaudiToday()

  function reload() {
    listOffers()
      .then((list) => setOffers(list ?? 'failed'))
      .catch(() => setOffers('failed'))
  }

  useEffect(() => {
    let isCurrent = true
    listOffers()
      .then((list) => isCurrent && setOffers(list ?? 'failed'))
      .catch(() => isCurrent && setOffers('failed'))
    return () => {
      isCurrent = false
    }
  }, [])

  function startNew() {
    const scope = staff.role === 'owner' ? null : [staff.branchId]
    setNotice(null)
    setEditing({ key: 'new', offer: emptyOffer(today, scope) })
  }

  function startEdit(offer) {
    setNotice(null)
    setEditing({ key: offer.id, offer })
  }

  // The form saved or deleted: back to the list, which loads again.
  function handleDone(message) {
    setEditing(null)
    setNotice(message)
    reload()
  }

  const branchesText = (offer) =>
    offer.branchIds
      ? offer.branchIds
          .map((id) =>
            localize(
              store.branches.find((branch) => branch.id === id) ?? {},
              'district',
            ),
          )
          .join(', ')
      : texts.allBranches

  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 pt-6 pb-16">
      <h1 className="text-2xl font-bold">{texts.title}</h1>
      <p className="text-muted">{texts.intro}</p>

      {editing ? (
        <OfferForm
          key={editing.key}
          initial={editing.offer}
          staff={staff}
          catalog={catalog}
          onDone={handleDone}
          onClose={() => setEditing(null)}
        />
      ) : (
        <>
          <button
            type="button"
            onClick={startNew}
            className={`${BUTTON_ACCENT} min-h-11 px-5`}
          >
            <PlusIcon className="size-5" />
            {texts.new}
          </button>
          <div role="status">
            {notice && (
              <p className="flex items-center gap-2 font-bold">
                <CheckIcon className="size-5 shrink-0 text-main-ink" />
                {notice}
              </p>
            )}
          </div>
          {offers === null && <p>{t.admin.loading}</p>}
          {offers === 'failed' && <p role="alert">{texts.loadFailed}</p>}
          {Array.isArray(offers) && offers.length === 0 && (
            <p className="flex items-center gap-2 text-muted">
              <TagIcon className="size-5 shrink-0" />
              {texts.empty}
            </p>
          )}
          {Array.isArray(offers) && offers.length > 0 && (
            <ul aria-label={texts.listLabel} className="space-y-3">
              {sortOffersForPanel(offers, today).map((offer) => (
                <li key={offer.id} className={SECTION}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-lg font-bold">
                        <bdi>{offer.titleAr}</bdi>
                      </h2>
                      <p className="text-sm text-muted">
                        {fillIn(texts.dates, {
                          from: formatDate(offer.startsOn, t.dateLocale),
                          to: formatDate(offer.endsOn, t.dateLocale),
                        })}
                      </p>
                      <p className="text-sm text-muted">
                        {fillIn(texts.for, { branches: branchesText(offer) })}
                        {' · '}
                        {fillIn(texts.products, { count: offer.items.length })}
                      </p>
                    </div>
                    <OfferStatusBadge status={getOfferStatus(offer, today)} />
                  </div>
                  {canEditOffer(staff, offer) ? (
                    <button
                      type="button"
                      onClick={() => startEdit(offer)}
                      aria-label={fillIn(texts.editLabel, {
                        title: offer.titleAr,
                      })}
                      className={`${BUTTON_OUTLINE} min-h-11 px-5`}
                    >
                      {texts.edit}
                    </button>
                  ) : (
                    <p className="text-sm text-muted">{texts.readOnly}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </main>
  )
}

export default OffersScreen
