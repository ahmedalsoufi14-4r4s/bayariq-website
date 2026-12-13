import { useEffect, useRef, useState } from 'react'
import { playChime, unlockChime } from '../admin/chime.js'
import MessageArea from '../admin/MessageArea.jsx'
import {
  AlertIcon,
  CashIcon,
  CardIcon,
  CheckIcon,
  TruckIcon,
} from '../components/Icons.jsx'
import { BUTTON_OUTLINE } from '../components/styles.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import {
  REFRESH_MS,
  deliverOrder,
  failDelivery,
  getDriverOrders,
  pickUpOrder,
} from '../lib/backend/driver.js'
import { isOpenForDriver, sortDriverOrders } from '../lib/driverSteps.js'
import { formatPrice } from '../lib/price.js'
import { fillIn } from '../lib/text.js'
import DriverOrderCard from './DriverOrderCard.jsx'

// The browser tab's title (outside the component: React's rules keep components from changing
// globals while they render).
function setPageTitle(text) {
  document.title = text
}

// One number of "طلباتي اليوم".
function Tile({ Icon, label, value }) {
  return (
    <div className="rounded-xl bg-surface p-3 text-center ring-1 ring-line">
      <Icon className="mx-auto size-6 text-main-ink" />
      <p className="text-sm text-muted">{label}</p>
      <p className="text-lg font-bold">{value}</p>
    </div>
  )
}

// The driver's orders: those of their branch given to them, asked for again every REFRESH_MS
// (polling: the database gives a driver nothing through Realtime). A new order plays the chime
// and is read out. The tab title counts the orders still waiting at the branch.
// onAccountOff runs when the database no longer takes this login as a driver who is on.
function DriverOrders({ onAccountOff }) {
  const { t } = useLanguage()
  const texts = t.driver
  // { branchId, name, orders, today }, or null until the first answer.
  const [data, setData] = useState(null)
  const [isOffline, setIsOffline] = useState(false)
  const [loadFailed, setLoadFailed] = useState(false)
  const [message, setMessage] = useState(null)
  const [announcement, setAnnouncement] = useState('')
  const [isSoundOn, setIsSoundOn] = useState(false)
  // Raised to ask at once after a step, instead of waiting for the timer.
  const [reloadCount, setReloadCount] = useState(0)
  // The ids of the open orders seen so far; null before the first answer (nothing is "new" then).
  const knownIds = useRef(null)

  useEffect(() => {
    let isCurrent = true
    let timer = null

    async function load() {
      clearTimeout(timer)
      const result = await getDriverOrders().catch(() => ({
        ok: false,
        code: 'offline',
      }))
      if (!isCurrent) return
      if (!result.ok && result.code === 'not_allowed') {
        onAccountOff()
        return
      }
      if (result.ok) {
        const open = result.data.orders.filter((order) =>
          isOpenForDriver(order.status),
        )
        if (knownIds.current) {
          const fresh = open.filter((order) => !knownIds.current.has(order.id))
          if (fresh.length > 0) {
            playChime()
            setAnnouncement(
              fillIn(texts.newOrders, {
                numbers: fresh.map((order) => order.number).join('، '),
              }),
            )
          }
        }
        knownIds.current = new Set(open.map((order) => order.id))
        setData(result.data)
        setIsOffline(false)
        setLoadFailed(false)
      } else {
        setIsOffline(true)
        setLoadFailed(true)
      }
      timer = setTimeout(load, REFRESH_MS)
    }

    function onVisible() {
      if (document.visibilityState === 'visible') load()
    }

    load()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      isCurrent = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [reloadCount, onAccountOff, texts.newOrders])

  // Browsers allow sound only after a tap on the page: the first tap anywhere turns it on.
  useEffect(() => {
    function unlock() {
      unlockChime()
      setIsSoundOn(true)
    }
    document.addEventListener('pointerdown', unlock, { once: true })
    return () => document.removeEventListener('pointerdown', unlock)
  }, [])

  const orders = data ? sortDriverOrders(data.orders) : []
  const current = orders.filter((order) => isOpenForDriver(order.status))
  const finished = orders.filter((order) => !isOpenForDriver(order.status))
  const waiting = current.filter((order) => order.status !== 'out_for_delivery')

  // "(2) طلبات التوصيل | مندوب بيارق" while orders wait at the branch.
  useEffect(() => {
    setPageTitle(
      fillIn(waiting.length > 0 ? texts.pageTitleWithNew : texts.pageTitle, {
        count: waiting.length,
      }),
    )
  }, [waiting.length, texts])

  // Runs one step; true when it worked (the card then closes its form).
  async function handleStep(action, order, ...values) {
    setMessage(null)
    let result
    if (action === 'pickUp') result = await pickUpOrder(order.id)
    if (action === 'deliver') result = await deliverOrder(order.id, ...values)
    if (action === 'fail') result = await failDelivery(order.id, ...values)
    result ??= { ok: false, code: 'unknown' }
    if (!result.ok && result.code === 'not_allowed') {
      onAccountOff()
      return false
    }
    setReloadCount((count) => count + 1)
    if (!result.ok) {
      setMessage({
        tone: 'error',
        text: texts.errors[result.code] ?? texts.errors.unknown,
      })
      return false
    }
    setMessage({
      tone: 'done',
      text: fillIn(texts.done[action], { number: order.number }),
    })
    return true
  }

  if (!data) {
    return (
      <main className="mx-auto max-w-xl px-4 py-10 text-center text-lg">
        {loadFailed ? (
          <div className="space-y-3">
            <p className="flex items-start justify-center gap-2 font-bold">
              <AlertIcon className="mt-0.5 size-6 shrink-0" />
              {texts.errors.loadFailed}
            </p>
            <button
              type="button"
              onClick={() => setReloadCount((count) => count + 1)}
              className={`${BUTTON_OUTLINE} min-h-14 px-6 text-lg`}
            >
              {texts.errors.retry}
            </button>
          </div>
        ) : (
          <p role="status">{texts.loading}</p>
        )}
      </main>
    )
  }

  const money = (amount) => formatPrice(Number(amount), t.currency)

  return (
    <main className="mx-auto max-w-xl space-y-5 px-4 pt-4 pb-16">
      {/* New orders are read out here (the list itself is not a live region: it changes often). */}
      <p aria-live="assertive" className="sr-only">
        {announcement}
      </p>

      <section aria-labelledby="today-title" className="space-y-2">
        <h2 id="today-title" className="text-xl font-bold">
          {texts.today.title}
        </h2>
        <div className="grid grid-cols-3 gap-2">
          <Tile
            Icon={CheckIcon}
            label={texts.today.delivered}
            value={data.today.delivered}
          />
          <Tile
            Icon={CashIcon}
            label={texts.today.cash}
            value={money(data.today.cash)}
          />
          <Tile
            Icon={CardIcon}
            label={texts.today.card}
            value={money(data.today.card)}
          />
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-3 text-muted">
        {isOffline ? (
          <p
            role="status"
            className="flex items-center gap-2 font-bold text-ink"
          >
            <AlertIcon className="size-5 shrink-0" />
            {texts.offline}
          </p>
        ) : (
          <p className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="size-2.5 rounded-full bg-main motion-safe:animate-pulse"
            />
            {texts.live}
          </p>
        )}
        {isSoundOn ? (
          <p className="flex items-center gap-1">
            <CheckIcon className="size-5 text-main-ink" />
            {texts.soundOn}
          </p>
        ) : (
          <button
            type="button"
            onClick={() => {
              unlockChime()
              setIsSoundOn(true)
            }}
            className={`${BUTTON_OUTLINE} min-h-11 px-4`}
          >
            {texts.soundOff}
          </button>
        )}
      </div>

      <MessageArea message={message} />

      <section aria-labelledby="current-title" className="space-y-3">
        <h2 id="current-title" className="text-xl font-bold">
          {fillIn(texts.current, { count: current.length })}
        </h2>
        {current.length === 0 && (
          <div className="card space-y-2 rounded-2xl border-2 border-dashed border-line bg-surface p-6 text-center">
            <TruckIcon className="mx-auto size-10 text-main-ink motion-safe:card-active:animate-wiggle" />
            <p className="text-lg font-bold">{texts.emptyTitle}</p>
            <p className="text-muted">{texts.empty}</p>
          </div>
        )}
        {current.map((order) => (
          <DriverOrderCard key={order.id} order={order} onStep={handleStep} />
        ))}
      </section>

      {finished.length > 0 && (
        <section aria-labelledby="finished-title" className="space-y-3">
          <h2 id="finished-title" className="text-xl font-bold">
            {fillIn(texts.finished, { count: finished.length })}
          </h2>
          {finished.map((order) => (
            <DriverOrderCard key={order.id} order={order} onStep={handleStep} />
          ))}
        </section>
      )}
    </main>
  )
}

export default DriverOrders
