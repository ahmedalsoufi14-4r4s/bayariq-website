import { useEffect, useMemo, useState } from 'react'
import { BUTTON_OUTLINE } from '../components/styles.js'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import {
  clearReview,
  saveReview,
  setProductHidden,
} from '../lib/backend/admin.js'
import {
  buildAnswer,
  hiddenEntries,
  reviewQueue,
  withHidden,
  withReview,
} from '../lib/productReview.js'
import { isWaitingForReview } from '../lib/productSettings.js'
import { fillIn } from '../lib/text.js'
import HiddenList from './HiddenList.jsx'
import MessageArea from './MessageArea.jsx'
import ProductSearch from './ProductSearch.jsx'
import ReviewQueue from './ReviewQueue.jsx'
import { useCatalog } from './useCatalog.js'

// The screen's three parts, as big buttons: search (hide or show), the hidden list, and (owners
// only) the price review.
function Tabs({ tabs, current, onChange }) {
  const { t } = useLanguage()
  return (
    <div
      role="group"
      aria-label={t.admin.products.tabsLabel}
      className={`grid gap-2 ${tabs.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}
    >
      {tabs.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
          aria-pressed={current === id}
          className={`min-h-12 rounded-2xl border px-2 text-sm font-bold transition duration-150 ease-out motion-safe:active:scale-95 ${
            current === id
              ? 'border-main bg-main text-on-main'
              : 'border-line bg-surface text-main-ink hover:bg-main-soft'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

// Everything on the screen once the products have loaded: what the staff decided so far is kept
// in `settings` and changed as each answer is saved, so nothing is asked of the database twice.
function ProductsBody({ staff, catalog, onWaitingChange }) {
  const { t, localize } = useLanguage()
  const texts = t.admin.products
  const isOwner = staff.role === 'owner'
  const [tab, setTab] = useState('search')
  const [settings, setSettings] = useState(catalog.settings)
  const [message, setMessage] = useState(null)
  // What is being saved: `${code}:${branchId}` for a switch, the code for a review answer.
  const [busy, setBusy] = useState(null)

  // The branches this login may change: an owner every branch, a manager their own.
  const branches = useMemo(
    () =>
      isOwner
        ? store.branches.filter((branch) => branch.active !== false)
        : store.branches.filter((branch) => branch.id === staff.branchId),
    [isOwner, staff.branchId],
  )
  const branchIds = useMemo(
    () => branches.map((branch) => branch.id),
    [branches],
  )
  const branchName = (id) => {
    const branch = store.branches.find((item) => item.id === id)
    return branch ? localize(branch, 'district') : id
  }

  // The products to search for hiding: those a branch of this login sells, except a price still
  // waiting for the review and one an owner hid for good (the review decides those).
  const candidates = useMemo(
    () =>
      catalog.allProducts.filter(
        (product) =>
          !isWaitingForReview(product, settings.reviews) &&
          settings.reviews[product.id]?.decision !== 'hidden' &&
          branchIds.some((id) => product.prices[id] !== undefined),
      ),
    [catalog.allProducts, settings.reviews, branchIds],
  )
  const entries = useMemo(
    () => hiddenEntries(settings.hidden, branchIds),
    [settings.hidden, branchIds],
  )
  const queue = useMemo(
    () => (isOwner ? reviewQueue(catalog.allProducts, settings.reviews) : []),
    [isOwner, catalog.allProducts, settings.reviews],
  )

  // The owners' counter on the tab bar follows the queue.
  useEffect(() => {
    if (isOwner) onWaitingChange(queue.length)
  }, [isOwner, queue.length, onWaitingChange])

  function problem(code) {
    return {
      tone: 'error',
      text: t.admin.errors[code] ?? t.admin.errors.unknown,
    }
  }

  // Hides a product in a branch (or shows it again) and says so, with an Undo.
  async function setHidden(code, name, branchId, isHidden) {
    setBusy(`${code}:${branchId}`)
    setMessage(null)
    const result = await setProductHidden(branchId, code, isHidden)
    setBusy(null)
    if (!result.ok) {
      setMessage(problem(result.code))
      return
    }
    setSettings((current) => ({
      ...current,
      hidden: withHidden(current.hidden, branchId, code, isHidden),
    }))
    setMessage({
      tone: 'done',
      text: fillIn(isHidden ? texts.done.hidden : texts.done.shown, {
        name,
        branch: branchName(branchId),
      }),
      action: {
        label: texts.undo,
        onClick: () => setHidden(code, name, branchId, !isHidden),
      },
    })
  }

  // An answer of the price review. Saved at once; "Undo" puts the question back. Gives true when
  // it was saved, so the card can close its name field.
  async function answer(product, choice, newName) {
    const payload = buildAnswer(product, choice, newName)
    if (!payload) {
      setMessage(problem('invalid_review_name'))
      return false
    }
    setBusy(product.id)
    setMessage(null)
    const result = await saveReview(payload)
    setBusy(null)
    if (!result.ok) {
      setMessage(problem(result.code))
      return false
    }
    setSettings((current) => ({
      ...current,
      reviews: withReview(current.reviews, product.id, {
        kind: payload.kind,
        decision: payload.decision,
        name: payload.name ?? null,
        carton: payload.carton ?? null,
      }),
    }))
    setMessage({
      tone: 'done',
      text: fillIn(texts.review.saved[SAVED_KEY[choice]], {
        name: payload.name ?? product.name,
      }),
      action: {
        label: texts.undo,
        onClick: () => undoAnswer(product.id),
      },
    })
    return true
  }

  async function undoAnswer(code) {
    setBusy(code)
    const result = await clearReview(code)
    setBusy(null)
    if (!result.ok) {
      setMessage(problem(result.code))
      return
    }
    setSettings((current) => ({
      ...current,
      reviews: withReview(current.reviews, code, null),
    }))
    setMessage({ tone: 'done', text: texts.review.undone })
  }

  const tabs = [
    { id: 'search', label: texts.tabs.search },
    {
      id: 'hidden',
      label: fillIn(texts.tabs.hidden, { count: entries.length }),
    },
    ...(isOwner
      ? [
          {
            id: 'review',
            label: fillIn(texts.tabs.review, { count: queue.length }),
          },
        ]
      : []),
  ]

  return (
    <>
      <Tabs
        tabs={tabs}
        current={tab}
        onChange={(next) => {
          setTab(next)
          // What the last action said belongs to the part it was done in.
          setMessage(null)
        }}
      />
      {/* Stays in view while the list below scrolls, so an answer's message is never out of sight. */}
      <div className="sticky top-2 z-10">
        <MessageArea message={message} />
      </div>
      {tab === 'search' && (
        <ProductSearch
          candidates={candidates}
          branches={branches}
          hidden={settings.hidden}
          busyKey={busy}
          onChange={(product, branch, isHidden) =>
            setHidden(product.id, product.name, branch.id, isHidden)
          }
        />
      )}
      {tab === 'hidden' && (
        <HiddenList
          entries={entries}
          byCode={catalog.byCode}
          busyKey={busy}
          onShow={(code, branchId, name) =>
            setHidden(code, name, branchId, false)
          }
        />
      )}
      {tab === 'review' && isOwner && (
        <section aria-labelledby="review-title" className="space-y-4">
          <h2 id="review-title" className="text-xl font-bold">
            {texts.review.title}
          </h2>
          <p className="text-muted">{texts.review.intro}</p>
          <ReviewQueue queue={queue} busyCode={busy} onAnswer={answer} />
        </section>
      )}
    </>
  )
}

// The key of the sentence that says what an answer did.
const SAVED_KEY = {
  correct: 'approved',
  hide: 'hidden',
  rename: 'fixed',
  onePiece: 'onePiece',
  wholePack: 'wholePack',
}

// The Products screen: hide or show a product in a branch, and (owners) answer the price review.
// What is hidden takes effect in the shop at runtime and is kept by POS code, so it survives the
// next replacement of the product data. Every change says so and can be undone.
function ProductsScreen({ staff, onWaitingChange }) {
  const { t } = useLanguage()
  const texts = t.admin.products
  const catalog = useCatalog()

  return (
    <main className="mx-auto max-w-4xl space-y-4 px-4 pt-6 pb-16">
      <h1 className="text-2xl font-bold">{texts.title}</h1>
      <p className="text-muted">{texts.intro}</p>
      {catalog.status === 'loading' && <p>{texts.loading}</p>}
      {catalog.status === 'failed' && (
        <div role="alert" className="flex flex-wrap items-center gap-3">
          <p className="font-bold">{texts.loadFailed}</p>
          <button
            type="button"
            onClick={catalog.retry}
            className={`${BUTTON_OUTLINE} min-h-11 px-5`}
          >
            {texts.retry}
          </button>
        </div>
      )}
      {catalog.status === 'ready' && (
        <ProductsBody
          staff={staff}
          catalog={catalog}
          onWaitingChange={onWaitingChange}
        />
      )}
    </main>
  )
}

export default ProductsScreen
