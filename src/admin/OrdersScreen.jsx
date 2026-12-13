import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertIcon } from '../components/Icons.jsx'
import { FilterIcon } from '../components/Icons.jsx'
import { BUTTON_OUTLINE, TEXT_BUTTON } from '../components/styles.js'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import {
  countNewOrders,
  listBranchDrivers,
  listOrders,
  signOut,
  watchOrders,
} from '../lib/backend/admin.js'
import { STATUS_FILTERS, applyOrderChange } from '../lib/orderFilters.js'
import { fillIn } from '../lib/text.js'
import { playChime, unlockChime } from './chime.js'
import { INPUT } from './fields.js'
import OrderDetails from './OrderDetails.jsx'
import OrderList from './OrderList.jsx'
import PaymentsSummary from './PaymentsSummary.jsx'
import { useAdminTitle } from './useAdminTitle.js'

// Why the orders could not be loaded, in place of the list (an empty list would read as "no
// orders"): the reason in plain words, "Try again", and for a login that may no longer read
// orders, "Sign out". The database's own code shows small, for whoever helps.
function LoadProblem({ problem, onRetry }) {
  const { t } = useLanguage()
  const texts = t.admin.orders.loadError
  const isAccess = problem.code === 'not_allowed'
  return (
    <div
      role="alert"
      className="space-y-3 rounded-2xl border-2 border-ink bg-surface p-5 shadow-sm"
    >
      <p className="flex items-start gap-2 text-lg font-bold">
        <AlertIcon className="mt-0.5 size-6 shrink-0" />
        {isAccess ? texts.noAccessTitle : texts.title}
      </p>
      <p>{texts[problem.code] ?? texts.unknown}</p>
      {problem.detail && (
        <p className="text-sm text-muted" dir="auto">
          {fillIn(texts.code, { code: problem.detail })}
        </p>
      )}
      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={onRetry}
          className={`${BUTTON_OUTLINE} min-h-11 px-5 font-bold`}
        >
          {t.admin.errors.retry}
        </button>
        {isAccess && (
          <button
            type="button"
            onClick={signOut}
            className={`${BUTTON_OUTLINE} min-h-11 px-5`}
          >
            {texts.signOut}
          </button>
        )}
      </div>
    </div>
  )
}

const DEFAULT_FILTERS = { branchId: '', status: 'open', from: '', to: '' }
const SOUND_KEY = 'bayariq-admin-sound'

function readSoundSetting() {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off'
  } catch {
    return true
  }
}

// The orders screen, the panel's home: the filters (branch for owners, status, dates), the list,
// and live updates. A new order appears without reloading, with a short sound (when on), and the
// number of orders waiting ("new") shows on a badge and in the tab title. A manager's login only
// ever gets their own branch's orders (the database's rules), so they have no branch filter.
function OrdersScreen({ staff }) {
  const { t, localize } = useLanguage()
  const texts = t.admin.orders
  const isOwner = staff.role === 'owner'
  const [filters, setFilters] = useState(DEFAULT_FILTERS)
  // Whether the folded filters (branch, one status, dates) are open: only the person decides.
  const [areFiltersOpen, setAreFiltersOpen] = useState(false)
  // Raised to load the list again (after the live connection came back, or "Try again").
  const [reloadCount, setReloadCount] = useState(0)
  // The list and which filters it belongs to: while they differ, the new list is loading.
  // error is null, or { code, detail } when the list could not be read.
  const [loaded, setLoaded] = useState({ key: null, orders: [], error: null })
  // The database no longer takes this login as an owner or a manager (turned off, or its role
  // changed): its rules then give an empty list, which must not read as "no orders".
  const [isAccessLost, setIsAccessLost] = useState(false)
  const [newCount, setNewCount] = useState(0)
  const [connection, setConnection] = useState('live')
  const [openOrder, setOpenOrder] = useState(null)
  const [isSoundOn, setIsSoundOn] = useState(readSoundSetting)
  // The branches' drivers (for "No driver" on a delivery), null while unknown.
  const [drivers, setDrivers] = useState(null)
  // Raised by every live change, so the payments of the day follow a delivery at once.
  const [changeCount, setChangeCount] = useState(0)
  useAdminTitle(texts.title, newCount)

  const query = useMemo(
    () => (isOwner ? filters : { ...filters, branchId: staff.branchId }),
    [filters, isOwner, staff.branchId],
  )
  const listKey = `${JSON.stringify(query)}#${reloadCount}`
  const isLoading = loaded.key !== listKey

  // The live updates need today's filters and sound setting without subscribing again.
  const queryRef = useRef(query)
  const soundRef = useRef(isSoundOn)
  const connectionRef = useRef('live')
  useEffect(() => {
    queryRef.current = query
    soundRef.current = isSoundOn
  }, [query, isSoundOn])

  useEffect(() => {
    let isCurrent = true
    listOrders(query)
      .then((orders) => {
        if (isCurrent) setLoaded({ key: listKey, orders, error: null })
      })
      .catch((error) => {
        if (!isCurrent) return
        setLoaded({
          key: listKey,
          orders: [],
          error: { code: error?.code ?? 'unknown', detail: error?.detail },
        })
      })
    countNewOrders('')
      .then((count) => isCurrent && setNewCount(count))
      .catch(() => {})
    listBranchDrivers()
      .then((list) => {
        if (!isCurrent) return
        setDrivers(list)
        setIsAccessLost(false)
      })
      .catch((error) => {
        if (isCurrent && error?.code === 'not_allowed') setIsAccessLost(true)
      })
    return () => {
      isCurrent = false
    }
  }, [query, listKey])

  // Subscribes once. Each change goes into the list (or out of it, when it no longer matches the
  // filters) and into the open dialog; a new order also plays the sound.
  useEffect(() => {
    // Sound is allowed once the person clicked on the page (signing in counts).
    unlockChime()
    window.addEventListener('pointerdown', unlockChime)
    const stopWatching = watchOrders(
      ({ type, order }) => {
        setLoaded((current) => ({
          ...current,
          orders: applyOrderChange(current.orders, order, queryRef.current),
        }))
        setOpenOrder((current) => (current?.id === order.id ? order : current))
        setChangeCount((count) => count + 1)
        if (type === 'insert' && soundRef.current) playChime()
        countNewOrders('')
          .then(setNewCount)
          .catch(() => {})
      },
      (status) => {
        // Back after a break: load the list again, for the orders missed meanwhile.
        if (status === 'live' && connectionRef.current === 'offline') {
          setReloadCount((count) => count + 1)
        }
        connectionRef.current = status
        setConnection(status)
      },
    )
    return () => {
      window.removeEventListener('pointerdown', unlockChime)
      stopWatching()
    }
  }, [])

  function changeFilter(event) {
    const { name, value } = event.target
    setFilters((current) => ({ ...current, [name]: value }))
  }

  function toggleSound(event) {
    const isOn = event.target.checked
    setIsSoundOn(isOn)
    try {
      localStorage.setItem(SOUND_KEY, isOn ? 'on' : 'off')
    } catch {
      // Storage is blocked: the choice lasts until the page is closed.
    }
  }

  // "Open orders" and "All orders", then each status by its name.
  const statusLabel = (status) =>
    status === 'open' || status === 'all'
      ? texts[status]
      : t.admin.status[status]
  const hasFilters = JSON.stringify(filters) !== JSON.stringify(DEFAULT_FILTERS)
  // Why the list cannot be trusted now: null, or { code, detail } (see LoadProblem).
  const problem = isAccessLost
    ? { code: 'not_allowed', detail: null }
    : loaded.error

  return (
    <main className="mx-auto max-w-6xl space-y-5 px-4 pt-6 pb-16">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-2xl font-bold">{texts.title}</h1>
        {/* Read out when it changes. Red: new orders are what must catch the eye. */}
        <p aria-live="polite" aria-atomic="true">
          {newCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent px-3 py-1 text-sm font-bold text-on-accent motion-safe:animate-pop">
              <AlertIcon className="size-4" />
              {fillIn(texts.newOrders, { count: newCount })}
            </span>
          )}
        </p>
        <div className="ms-auto flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {/* Whether new orders arrive by themselves right now: a dot and words. */}
          <p role="status" className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className={`size-2.5 rounded-full ${connection === 'live' ? 'bg-main motion-safe:animate-pulse' : 'bg-muted'}`}
            />
            {connection === 'live' ? texts.live : texts.reconnecting}
          </p>
          <label className="flex min-h-11 cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              checked={isSoundOn}
              onChange={toggleSound}
              className="size-4 accent-main-ink"
            />
            {texts.sound}
          </label>
        </div>
      </div>

      {/* The day's money first: a card of its own, so it is found without looking. */}
      <PaymentsSummary staff={staff} refreshKey={changeCount} />

      {/* The two lists a shop needs all day are one tap; the rest (branch, a single status, dates) is folded away. */}
      <div
        role="group"
        aria-label={texts.quick}
        className="flex flex-wrap gap-2"
      >
        {['open', 'all'].map((status) => (
          <button
            key={status}
            type="button"
            onClick={() => setFilters((current) => ({ ...current, status }))}
            aria-pressed={filters.status === status}
            className={`${BUTTON_OUTLINE} min-h-12 px-6 text-lg font-bold ${filters.status === status ? 'bg-main-soft ring-2 ring-main-ink' : ''}`}
          >
            {texts[status]}
          </button>
        ))}
      </div>
      <details
        open={areFiltersOpen}
        onToggle={(event) => setAreFiltersOpen(event.currentTarget.open)}
        className="rounded-2xl bg-surface shadow-sm ring-1 ring-line"
      >
        <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 font-bold">
          <FilterIcon className="size-5" />
          {texts.moreFilters}
        </summary>
        <fieldset className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <legend className="sr-only">{texts.filters}</legend>
          {isOwner && (
            <div>
              <label htmlFor="filter-branch" className="text-sm">
                {texts.branch}
              </label>
              <select
                id="filter-branch"
                name="branchId"
                value={filters.branchId}
                onChange={changeFilter}
                className={INPUT}
              >
                <option value="">{texts.allBranches}</option>
                {store.branches.map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {localize(branch, 'district')}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="filter-status" className="text-sm">
              {texts.status}
            </label>
            <select
              id="filter-status"
              name="status"
              value={filters.status}
              onChange={changeFilter}
              className={INPUT}
            >
              {STATUS_FILTERS.map((status) => (
                <option key={status} value={status}>
                  {statusLabel(status)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="filter-from" className="text-sm">
              {texts.from}
            </label>
            <input
              id="filter-from"
              name="from"
              type="date"
              value={filters.from}
              max={filters.to || undefined}
              onChange={changeFilter}
              className={INPUT}
            />
          </div>
          <div>
            <label htmlFor="filter-to" className="text-sm">
              {texts.to}
            </label>
            <input
              id="filter-to"
              name="to"
              type="date"
              value={filters.to}
              min={filters.from || undefined}
              onChange={changeFilter}
              className={INPUT}
            />
          </div>
        </fieldset>
      </details>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p aria-live="polite" className="text-sm text-muted">
          {isLoading
            ? t.admin.loading
            : fillIn(texts.count, { count: loaded.orders.length })}
        </p>
        {hasFilters && (
          <button
            type="button"
            onClick={() => setFilters(DEFAULT_FILTERS)}
            className={TEXT_BUTTON}
          >
            {texts.clearFilters}
          </button>
        )}
      </div>

      {!isLoading && problem && (
        <LoadProblem
          problem={problem}
          onRetry={() => setReloadCount((count) => count + 1)}
        />
      )}
      {!isLoading && !problem && loaded.orders.length === 0 && (
        <div className="space-y-3 rounded-2xl bg-surface p-6 text-center shadow-sm ring-1 ring-line">
          <p className="text-lg font-bold">
            {hasFilters ? texts.empty : texts.emptyOpenTitle}
          </p>
          <p className="text-muted">
            {hasFilters ? texts.emptyHint : texts.emptyOpen}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={() => setFilters(DEFAULT_FILTERS)}
              className={`${BUTTON_OUTLINE} min-h-11 px-5`}
            >
              {texts.clearFilters}
            </button>
          )}
        </div>
      )}
      {!isAccessLost && loaded.orders.length > 0 && (
        <OrderList
          orders={loaded.orders}
          showBranch={isOwner}
          drivers={drivers}
          onOpen={setOpenOrder}
        />
      )}

      {openOrder && (
        <OrderDetails
          key={openOrder.id}
          order={openOrder}
          drivers={drivers}
          onClose={() => setOpenOrder(null)}
        />
      )}
    </main>
  )
}

export default OrdersScreen
