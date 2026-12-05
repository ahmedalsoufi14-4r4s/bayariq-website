import { useEffect, useMemo, useState } from 'react'
import {
  BUTTON_ACCENT,
  BUTTON_MAIN,
  BUTTON_OUTLINE,
} from '../components/styles.js'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { listFeatured, saveFeatured } from '../lib/backend/admin.js'
import { OFFER_LIMITS, validateFeatured } from '../lib/offerSettings.js'
import { fillIn } from '../lib/text.js'
import { INPUT } from './fields.js'
import MessageArea from './MessageArea.jsx'
import ProductPicker from './ProductPicker.jsx'
import { useCatalog } from './useCatalog.js'

// One branch's featured list: the products customers see first on the home page, in order. It
// starts from `saved` (what the database holds) and keeps its own draft; the screen gives it a new
// key for each branch. Only products this branch sells, and that are not pickup only, can be
// chosen (the database checks again). Saving says so and can be undone; "Delete all" asks first.
function FeaturedForm({ branchId, saved, catalog, onSaved, onDirtyChange }) {
  const { t, localize } = useLanguage()
  const texts = t.admin.featured
  const [codes, setCodes] = useState(saved)
  const [isSaving, setIsSaving] = useState(false)
  const [isConfirmingClear, setIsConfirmingClear] = useState(false)
  const [message, setMessage] = useState(null)
  const isDirty = JSON.stringify(codes) !== JSON.stringify(saved)

  useEffect(() => {
    onDirtyChange(isDirty)
  }, [isDirty, onDirtyChange])

  const candidates = useMemo(
    () =>
      catalog.products.filter(
        (product) =>
          product.prices?.[branchId] !== undefined && !product.pickupOnly,
      ),
    [catalog.products, branchId],
  )
  const branch = store.branches.find((item) => item.id === branchId)

  function change(next) {
    setCodes(next)
    setIsConfirmingClear(false)
  }

  // Saves a list (the draft, or the one before for "Undo") and says what happened.
  async function persist(list, makeMessage) {
    const problem = validateFeatured(list)
    if (problem) {
      setMessage({ tone: 'error', text: t.admin.errors[problem] })
      return false
    }
    setIsSaving(true)
    const result = await saveFeatured(branchId, list)
    setIsSaving(false)
    if (!result.ok) {
      setMessage({
        tone: 'error',
        text: t.admin.errors[result.code] ?? t.admin.errors.unknown,
      })
      return false
    }
    setMessage(makeMessage())
    onSaved(branchId, list)
    return true
  }

  async function handleSave() {
    const before = saved
    await persist(codes, () => ({
      tone: 'done',
      text:
        codes.length === 0
          ? texts.savedDefault
          : fillIn(texts.saved, {
              branch: branch ? localize(branch, 'district') : '',
            }),
      action: {
        label: texts.undo,
        onClick: async () => {
          const ok = await persist(before, () => ({
            tone: 'done',
            text: texts.undone,
          }))
          if (ok) setCodes(before)
        },
      },
    }))
  }

  function handleClear() {
    const before = codes
    setCodes([])
    setIsConfirmingClear(false)
    setMessage({
      tone: 'done',
      text: texts.cleared,
      action: {
        label: texts.undo,
        onClick: () => {
          setCodes(before)
          setMessage(null)
        },
      },
    })
  }

  return (
    <div className="space-y-5">
      <section className="space-y-4 rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-line">
        {codes.length === 0 && saved.length === 0 && (
          <p className="rounded-xl bg-main-soft p-4 font-bold text-main-ink">
            {texts.noChoice}
          </p>
        )}
        <ProductPicker
          idPrefix="featured"
          catalog={catalog}
          candidates={candidates}
          codes={codes}
          onChange={change}
          max={OFFER_LIMITS.featured}
          priceBranchIds={[branchId]}
        />
        {codes.length > 0 && !isConfirmingClear && (
          <button
            type="button"
            onClick={() => setIsConfirmingClear(true)}
            className={`${BUTTON_OUTLINE} min-h-11 px-5`}
          >
            {texts.clear}
          </button>
        )}
        {isConfirmingClear && (
          <div
            role="alertdialog"
            aria-label={texts.confirmClear}
            className="space-y-3 rounded-xl border border-line bg-canvas p-3"
          >
            <p className="font-bold">{texts.confirmClear}</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleClear}
                className={`${BUTTON_MAIN} min-h-11 px-5`}
              >
                {texts.confirmYes}
              </button>
              <button
                type="button"
                onClick={() => setIsConfirmingClear(false)}
                className={`${BUTTON_OUTLINE} min-h-11 px-5`}
              >
                {texts.confirmNo}
              </button>
            </div>
          </div>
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
                setCodes(saved)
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

// The featured products screen: the list shown first on a branch's home page, in the order
// chosen. An owner chooses the branch; a manager has theirs. With no list chosen, the shop shows
// its default featured products.
function FeaturedScreen({ staff }) {
  const { t, localize } = useLanguage()
  const texts = t.admin.featured
  const catalog = useCatalog()
  const isOwner = staff.role === 'owner'
  // null while loading, 'failed', or { 'al-mahamid': ['code', …], … }.
  const [lists, setLists] = useState(null)
  const [chosenId, setChosenId] = useState(store.branches[0].id)
  // Whether the form has changes that are not saved: the owner may not switch branch meanwhile.
  const [isDirty, setIsDirty] = useState(false)
  const branchId = isOwner ? chosenId : staff.branchId

  useEffect(() => {
    let isCurrent = true
    listFeatured()
      .then((answer) => isCurrent && setLists(answer ?? 'failed'))
      .catch(() => isCurrent && setLists('failed'))
    return () => {
      isCurrent = false
    }
  }, [])

  // What was just saved replaces the branch's list, so choosing another branch and coming back
  // shows it.
  function handleSaved(id, codes) {
    setLists((current) => {
      const next = { ...current }
      if (codes.length === 0) delete next[id]
      else next[id] = codes
      return next
    })
  }

  return (
    <main className="mx-auto max-w-4xl space-y-5 px-4 pt-6 pb-16">
      <h1 className="text-2xl font-bold">{texts.title}</h1>
      <p className="text-muted">
        {fillIn(texts.intro, { max: OFFER_LIMITS.featured })}
      </p>

      {isOwner && (
        <div className="max-w-xs">
          <label htmlFor="featured-branch" className="font-bold">
            {texts.branch}
          </label>
          <select
            id="featured-branch"
            value={chosenId}
            onChange={(event) => setChosenId(event.target.value)}
            disabled={isDirty}
            aria-describedby="featured-branch-hint"
            className={`${INPUT} min-h-12`}
          >
            {store.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {localize(branch, 'district')}
              </option>
            ))}
          </select>
          {isDirty && (
            <p id="featured-branch-hint" className="mt-1 text-sm text-muted">
              {texts.branchLocked}
            </p>
          )}
        </div>
      )}

      {lists === null && <p>{t.admin.loading}</p>}
      {lists === 'failed' && (
        <p role="alert" className="font-bold">
          {texts.loadFailed}
        </p>
      )}
      {lists && lists !== 'failed' && (
        <FeaturedForm
          key={branchId}
          branchId={branchId}
          saved={lists[branchId] ?? []}
          catalog={catalog}
          onSaved={handleSaved}
          onDirtyChange={setIsDirty}
        />
      )}
    </main>
  )
}

export default FeaturedScreen
