import { useEffect, useState } from 'react'
import { useBranchLabel } from '../branch/useBranchLabel.js'
import CopyButton from '../components/CopyButton.jsx'
import EmptyState from '../components/EmptyState.jsx'
import {
  AlertIcon,
  CheckIcon,
  ClockIcon,
  ReceiptIcon,
  ShieldIcon,
  TruckIcon,
} from '../components/Icons.jsx'
import PageTitle from '../components/PageTitle.jsx'
import { BUTTON_MAIN, BUTTON_OUTLINE } from '../components/styles.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { TRACK_REFRESH_MS, trackOrder } from '../lib/backend/index.js'
import { loadMyOrders } from '../lib/myOrders.js'
import { formatOrderTime, isTrackingFinal } from '../lib/orderTracking.js'
import { formatPrice } from '../lib/price.js'
import { trackHash } from '../lib/routes.js'
import { fillIn } from '../lib/text.js'
import Link from '../router/Link.jsx'
import { usePageTitle } from '../router/usePageTitle.js'
import { useStore } from '../settings/SettingsContext.js'

// "طلباتي" (#/orders): the orders sent from this device in the last 30 days (src/lib/myOrders.js),
// each with its number (and a copy button), branch, time, total, its status now and the tracking
// link. No login: the list lives in this browser only. The status comes from track_order with
// each order's own token, asked again every TRACK_REFRESH_MS (and when the tab comes back) until
// every order is finished.
function MyOrdersPage() {
  const { t } = useLanguage()
  const texts = t.myOrders
  usePageTitle(texts.title)
  const [orders] = useState(loadMyOrders)
  // { [number]: { status: 'found', order } | { status: 'notFound' } | { status: 'offline' } }
  const [answers, setAnswers] = useState({})

  useEffect(() => {
    if (orders.length === 0) return undefined
    let isCurrent = true
    let timer = null
    // The orders whose status can still change (all of them before the first answer).
    let waiting = orders

    async function ask() {
      clearTimeout(timer)
      const results = await Promise.all(
        waiting.map((order) => trackOrder(order.number, order.token)),
      )
      if (!isCurrent) return
      setAnswers((current) => {
        const next = { ...current }
        waiting.forEach((order, index) => {
          // No answer this time: keep the status already shown, if there is one.
          if (results[index].status !== 'offline' || !next[order.number]) {
            next[order.number] = results[index]
          }
        })
        return next
      })
      waiting = waiting.filter((order, index) => {
        const answer = results[index]
        if (answer.status === 'notFound') return false
        return !(
          answer.status === 'found' && isTrackingFinal(answer.order.status)
        )
      })
      if (waiting.length > 0) timer = setTimeout(ask, TRACK_REFRESH_MS)
    }

    function onVisible() {
      if (document.visibilityState === 'visible' && waiting.length > 0) ask()
    }

    ask()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      isCurrent = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [orders])

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <PageTitle>{texts.title}</PageTitle>
      <div className="mt-6 space-y-4">
        {orders.length === 0 ? (
          <EmptyState Icon={ReceiptIcon} text={texts.empty}>
            <Link to="#/" className={`${BUTTON_MAIN} px-5 py-2`}>
              {texts.shop}
            </Link>
          </EmptyState>
        ) : (
          <>
            <p className="text-muted">{texts.intro}</p>
            <ul className="space-y-4">
              {orders.map((order) => (
                <li key={order.number}>
                  <MyOrderCard order={order} answer={answers[order.number]} />
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="flex items-start gap-2 text-sm text-muted">
          <ShieldIcon className="mt-0.5 size-5 shrink-0" />
          {texts.privacy}
        </p>
      </div>
    </div>
  )
}

// The status line of one order: an icon and words (never a color alone).
function OrderStatus({ answer }) {
  const { t } = useLanguage()
  const texts = t.myOrders
  let Icon = ClockIcon
  let text = texts.checking
  if (answer?.status === 'offline') {
    Icon = AlertIcon
    text = texts.offline
  } else if (answer?.status === 'notFound') {
    Icon = AlertIcon
    text = texts.notFound
  } else if (answer?.status === 'found') {
    const status = answer.order.status
    text = texts.status[status] ?? texts.checking
    if (status === 'delivered' || status === 'picked_up') Icon = CheckIcon
    if (status === 'cancelled' || status === 'delivery_failed') Icon = AlertIcon
  }
  return (
    <p className="flex items-center gap-2 rounded-xl bg-main-soft px-3 py-2 font-bold text-main-ink">
      <Icon className="size-5 shrink-0" />
      <span>
        <span className="sr-only">{texts.statusLabel} </span>
        {text}
      </span>
    </p>
  )
}

function MyOrderCard({ order, answer }) {
  const { t } = useLanguage()
  const texts = t.myOrders
  const store = useStore()
  const branchLabel = useBranchLabel()
  const branch = store.branches.find((item) => item.id === order.branchId)

  return (
    <article
      aria-labelledby={`order-${order.number}`}
      className="card space-y-4 rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-line"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={`order-${order.number}`}>
          <span className="block text-sm text-muted">{texts.number}</span>
          {/* The number reads left to right, also in Arabic: "MH-1024". */}
          <span dir="ltr" className="text-2xl font-bold text-main-ink">
            {order.number}
          </span>
        </h2>
        <div>
          <CopyButton text={order.number} />
        </div>
      </div>

      <div aria-live="polite">
        <OrderStatus answer={answer} />
      </div>

      <dl className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-muted">{texts.branch}</dt>
          <dd className="font-bold">
            {branch ? branchLabel(branch) : order.branchId}
          </dd>
        </div>
        <div>
          <dt className="text-muted">{texts.placedAt}</dt>
          <dd className="font-bold">
            {formatOrderTime(order.placedAt, t.dateLocale)}
          </dd>
        </div>
        <div>
          <dt className="text-muted">{texts.mode}</dt>
          <dd className="font-bold">{texts[order.mode]}</dd>
        </div>
        {order.total !== null && (
          <div>
            <dt className="text-muted">{texts.total}</dt>
            <dd className="font-bold">
              {formatPrice(order.total, t.currency)}
            </dd>
          </div>
        )}
      </dl>

      <Link
        to={trackHash(order.number, order.token)}
        aria-label={fillIn(texts.trackLabel, { number: order.number })}
        className={`${BUTTON_OUTLINE} min-h-11 gap-2 px-5`}
      >
        <TruckIcon className="size-5" />
        {texts.track}
      </Link>
    </article>
  )
}

export default MyOrdersPage
