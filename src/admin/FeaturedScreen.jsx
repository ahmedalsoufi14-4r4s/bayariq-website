import { useEffect, useMemo, useState } from 'react'
import { BUTTON_ACCENT, BUTTON_OUTLINE } from '../components/styles.js'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { listFeatured, saveFeatured } from '../lib/backend/admin.js'
import { OFFER_LIMITS, validateFeatured } from '../lib/offerSettings.js'
import { fillIn } from '../lib/text.js'
import { INPUT } from './fields.js'
import { FormMessage } from './LoginScreen.jsx'
import ProductChooser from './ProductChooser.jsx'
import { useCatalog } from './useCatalog.js'

const SECTION =
  'space-y-4 rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-line'

// One branch's featured list as a form: the chosen products in order. It starts from `initial` and
// keeps its own draft; the screen gives it a new key for each branch. Only products this branch
// sells, and that are not pickup only, can be chosen (the database checks again).
function FeaturedForm({ branchId, initial, catalog, onSaved }) {
  const { t } = useLanguage()
  const texts = t.admin.featured
  const [codes, setCodes] = useState(initial)
  const [isSaving, setIsSaving] = useState(false)
  const [message, setMessage] = useState({ error: null, done: null })

  const candidates = useMemo(
    () =>
      catalog.products.filter(
        (product) =>
          product.prices?.[branchId] !== undefined && !product.pickupOnly,
      ),
    [catalog.products, branchId],
  )

  function change(next) {
    setCodes(next)
    setMessage({ error: null, done: null })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    const problem = validateFeatured(codes)
    if (problem) {
      setMessage({ error: t.admin.errors[problem], done: null })
      return
    }
    setIsSaving(true)
    const result = await saveFeatured(branchId, codes)
    setIsSaving(false)
    if (!result.ok) {
      setMessage({
        error: t.admin.errors[result.code] ?? t.admin.errors.unknown,
        done: null,
      })
      return
    }
    setMessage({
      error: null,
      done: codes.length === 0 ? texts.savedDefault : texts.saved,
    })
    onSaved(branchId, codes)
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <section className={SECTION}>
        {codes.length === 0 ? (
          <p>{texts.noChoice}</p>
        ) : (
          <p className="font-bold">
            {fillIn(texts.count, {
              count: codes.length,
              max: OFFER_LIMITS.featured,
            })}
          </p>
        )}
        <ProductChooser
          idPrefix="featured"
          catalog={catalog}
          candidates={candidates}
          codes={codes}
          onChange={change}
          max={OFFER_LIMITS.featured}
          priceBranchIds={[branchId]}
        />
        {codes.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => change([])}
              className={`${BUTTON_OUTLINE} min-h-11 px-5`}
            >
              {texts.clear}
            </button>
            <p className="mt-1 text-sm text-muted">{texts.clearHint}</p>
          </div>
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
      <p className="text-muted">{texts.intro}</p>

      {isOwner && (
        <div className="max-w-xs">
          <label htmlFor="featured-branch" className="text-sm font-bold">
            {texts.branch}
          </label>
          <select
            id="featured-branch"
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

      {lists === null && <p>{t.admin.loading}</p>}
      {lists === 'failed' && <p role="alert">{texts.loadFailed}</p>}
      {lists && lists !== 'failed' && (
        <FeaturedForm
          key={branchId}
          branchId={branchId}
          initial={lists[branchId] ?? []}
          catalog={catalog}
          onSaved={handleSaved}
        />
      )}
    </main>
  )
}

export default FeaturedScreen
