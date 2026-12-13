import { useEffect, useRef, useState } from 'react'
import {
  AlertIcon,
  ChatIcon,
  CloseIcon,
  MapPinIcon,
  PhoneIcon,
} from '../components/Icons.jsx'
import {
  BUTTON_ACCENT,
  BUTTON_MAIN,
  BUTTON_OUTLINE,
  ICON_BUTTON,
} from '../components/styles.js'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { getOrderDetails, setOrderStatus } from '../lib/backend/admin.js'
import { formatDistance } from '../lib/delivery.js'
import { driverWarning } from '../lib/driverSteps.js'
import { localPhone } from '../lib/orderFilters.js'
import { getNextStatuses } from '../lib/orderStatus.js'
import { formatPrice } from '../lib/price.js'
import { fillIn } from '../lib/text.js'
import { INPUT } from './fields.js'
import { formatDateTime } from './format.js'
import MessageArea from './MessageArea.jsx'
import StatusBadge from './StatusBadge.jsx'

// One labelled detail of the order (a <dt> and its <dd>), left out when it is empty.
function Detail({ label, children }) {
  if (children === null || children === undefined || children === '')
    return null
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="font-bold whitespace-pre-line">{children}</dd>
    </div>
  )
}

function SumLine({ label, children, isTotal = false }) {
  return (
    <div
      className={`flex justify-between gap-4 ${isTotal ? 'border-t border-line pt-2 text-lg font-bold' : ''}`}
    >
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

// The whole order in a dialog: customer (with Call and WhatsApp), delivery or pickup, payment,
// the products and sums, the history (who changed what, and when), and the buttons for the next
// allowed step. Cancelling asks for a reason. order is the list's copy, which live updates keep
// current; the items and history load when it opens and after every change. drivers: the
// branches' drivers, for the driver's name and the warning when no driver will see a delivery.
function OrderDetails({ order, drivers = null, onClose }) {
  const { t, language, localize } = useLanguage()
  const texts = t.admin.details
  const dialogRef = useRef(null)
  const [details, setDetails] = useState(null)
  const [isCancelling, setIsCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const [isSaving, setIsSaving] = useState(false)
  const [message, setMessage] = useState(null)

  useEffect(() => {
    dialogRef.current.showModal()
  }, [])

  // Loads again when the order changes (updatedAt), so a new step shows in the history.
  useEffect(() => {
    let isCurrent = true
    getOrderDetails(order.id)
      .then((loaded) => isCurrent && setDetails({ id: order.id, ...loaded }))
      .catch(
        () =>
          isCurrent &&
          setMessage({ tone: 'error', text: t.admin.errors.offline }),
      )
    return () => {
      isCurrent = false
    }
  }, [order.id, order.updatedAt, t])

  const branch = store.branches.find((item) => item.id === order.branchId)
  // [step forward, 'cancelled'], or nothing once the order is finished.
  const [forward, cancelled] = getNextStatuses(order.status, order.mode)
  const canCancel = cancelled === 'cancelled'
  const money = (amount) => formatPrice(amount, t.currency)

  async function move(status, why = null) {
    setIsSaving(true)
    setMessage(null)
    const result = await setOrderStatus(order.id, status, why)
    setIsSaving(false)
    if (!result.ok) {
      setMessage({
        tone: 'error',
        text: t.admin.errors[result.code] ?? t.admin.errors.unknown,
      })
      return
    }
    setIsCancelling(false)
    setReason('')
    setMessage({
      tone: 'done',
      text: fillIn(texts.updated, { status: t.admin.status[status] }),
    })
  }

  function handleCancel(event) {
    event.preventDefault()
    move('cancelled', reason.trim())
  }

  function close() {
    dialogRef.current.close()
  }

  let fee = money(order.deliveryFee ?? 0)
  if (order.deliveryFee === null) fee = texts.feeToConfirm
  else if (order.deliveryFee === 0) fee = texts.free

  // The same words as the WhatsApp message: "شبكة", "كاش، المبلغ مضبوط", "كاش، يحتاج صرف من 500 ريال".
  const words = t.order.message
  let payment = words.card
  if (order.payment === 'cash') {
    payment = order.changeNote
      ? fillIn(words.cashChange, { note: order.changeNote })
      : words.cashExact
  }

  const items = details?.id === order.id ? details.items : null
  const history = details?.id === order.id ? details.history : []

  // The driver's reason in the page's words ("no_answer"), or what they wrote for "other".
  const reasonText = (step) =>
    step.toStatus === 'delivery_failed'
      ? (texts.failReasons[step.reason] ?? step.reason)
      : step.reason
  const lastFailure = history.findLast(
    (step) => step.toStatus === 'delivery_failed',
  )
  const driver = drivers?.find((item) => item.userId === order.driverId)
  const warning = driverWarning(order, drivers)

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={(event) => event.target === dialogRef.current && close()}
      aria-labelledby="order-details-title"
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-2xl bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/50 dark:backdrop:bg-black/70"
    >
      <div className="space-y-5 p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-2">
            <h2 id="order-details-title" className="text-xl font-bold">
              {fillIn(texts.title, { number: order.number })}
            </h2>
            <StatusBadge status={order.status} />
          </div>
          <button
            type="button"
            onClick={close}
            aria-label={texts.close}
            className={`${ICON_BUTTON} -m-2.5 hover:bg-main-soft`}
          >
            <CloseIcon className="size-6 transition duration-300 ease-out motion-safe:group-hover:rotate-90" />
          </button>
        </div>

        {/* The buttons for the next step: the step forward is the main action (red). */}
        {forward || canCancel ? (
          <div className="flex flex-wrap gap-2">
            {forward && (
              <button
                type="button"
                disabled={isSaving}
                onClick={() => move(forward)}
                className={`${BUTTON_ACCENT} min-h-11 px-5`}
              >
                {isSaving && texts.saving}
                {!isSaving &&
                  (order.status === 'delivery_failed'
                    ? t.admin.actions.backToPreparing
                    : t.admin.actions[forward])}
              </button>
            )}
            {canCancel && !isCancelling && (
              <button
                type="button"
                disabled={isSaving}
                onClick={() => setIsCancelling(true)}
                className={`${BUTTON_OUTLINE} min-h-11 px-4`}
              >
                {t.admin.actions.cancelled}
              </button>
            )}
          </div>
        ) : (
          <p className="text-sm text-muted">{texts.finished}</p>
        )}
        {isCancelling && (
          <form
            onSubmit={handleCancel}
            className="space-y-3 rounded-2xl border border-line bg-canvas p-4"
          >
            <div>
              <label htmlFor="cancel-reason" className="font-bold">
                {texts.cancelReason}
              </label>
              <textarea
                id="cancel-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                required
                maxLength={300}
                rows={2}
                aria-describedby="cancel-help"
                className={INPUT}
              />
              <p id="cancel-help" className="mt-1 text-sm text-muted">
                {texts.cancelHelp}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={isSaving}
                className={`${BUTTON_MAIN} min-h-11 px-4`}
              >
                {texts.confirmCancel}
              </button>
              <button
                type="button"
                onClick={() => setIsCancelling(false)}
                className={`${BUTTON_OUTLINE} min-h-11 px-4`}
              >
                {texts.keep}
              </button>
            </div>
          </form>
        )}
        <MessageArea message={message} />
        {/* What needs the branch now: the driver brought it back, or no driver will see it. */}
        {(order.status === 'delivery_failed' || warning) && (
          <p className="flex items-start gap-2 rounded-xl border border-line bg-canvas p-3 font-bold">
            <AlertIcon className="mt-0.5 size-5 shrink-0" />
            {order.status === 'delivery_failed'
              ? fillIn(texts.failed, {
                  reason: lastFailure ? reasonText(lastFailure) : '…',
                })
              : fillIn(texts[warning], { name: driver?.name ?? '' })}
          </p>
        )}

        <dl className="grid gap-3 sm:grid-cols-2">
          <Detail label={texts.placedAt}>
            {formatDateTime(order.createdAt, t.dateLocale)}
          </Detail>
          <Detail label={texts.branch}>
            {branch ? localize(branch, 'district') : order.branchId}
          </Detail>
          <Detail label={texts.customer}>{order.customerName}</Detail>
          <Detail label={texts.phone}>
            <span dir="ltr">{localPhone(order.customerPhone)}</span>
          </Detail>
          <Detail label={t.admin.orders.columns.mode}>
            {t.admin.mode[order.mode]}
          </Detail>
          <Detail label={texts.payment}>{payment}</Detail>
          {driver && <Detail label={texts.driver}>{driver.name}</Detail>}
          <Detail label={texts.district}>{order.district}</Detail>
          <Detail label={texts.time}>{order.preferredTime}</Detail>
          {order.distanceKm !== null && (
            <Detail label={texts.location}>
              {fillIn(texts.distance, {
                distance: formatDistance(order.distanceKm, language),
              })}
            </Detail>
          )}
          {order.cancelReason && (
            <Detail label={texts.cancelReason}>{order.cancelReason}</Detail>
          )}
        </dl>
        <dl className="grid gap-3">
          <Detail label={texts.notes}>{order.notes}</Detail>
          <Detail label={texts.extraItems}>{order.extraItems}</Detail>
        </dl>

        {/* Call or message the customer, and their place on the map when they shared it. */}
        <div className="flex flex-wrap gap-2">
          <a
            href={`tel:+${order.customerPhone}`}
            className={`${BUTTON_OUTLINE} min-h-11 px-4`}
          >
            <PhoneIcon className="size-5" />
            {texts.call}
          </a>
          <a
            href={`https://wa.me/${order.customerPhone}`}
            target="_blank"
            rel="noopener noreferrer"
            className={`${BUTTON_OUTLINE} min-h-11 px-4`}
          >
            <ChatIcon className="size-5" />
            {texts.whatsapp}
          </a>
          {order.locationUrl && (
            <a
              href={order.locationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`${BUTTON_OUTLINE} min-h-11 px-4`}
            >
              <MapPinIcon className="size-5" />
              {texts.location}
            </a>
          )}
        </div>

        <section aria-labelledby="order-items-title" className="space-y-2">
          <h3 id="order-items-title" className="font-bold">
            {texts.items}
          </h3>
          {items === null ? (
            <p className="text-sm text-muted">{texts.loadingDetails}</p>
          ) : (
            <ul className="divide-y divide-line rounded-xl ring-1 ring-line">
              {items.map((item) => (
                <li
                  key={item.posCode}
                  className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-3 py-2"
                >
                  <span lang="ar" dir="rtl" className="min-w-0 flex-1">
                    {item.name}
                    {item.pickupOnly && (
                      <span className="ms-2 text-sm text-muted">
                        ({texts.pickupOnly})
                      </span>
                    )}
                  </span>
                  <span className="text-sm text-muted">
                    {t.products.units[item.unit] ?? item.unit} ·{' '}
                    {money(item.unitPrice)} × {item.quantity}
                  </span>
                  <span className="font-bold">{money(item.lineTotal)}</span>
                </li>
              ))}
            </ul>
          )}
          <dl className="space-y-1">
            <SumLine label={texts.subtotal}>{money(order.subtotal)}</SumLine>
            {order.mode === 'delivery' && (
              <SumLine label={texts.deliveryFee}>{fee}</SumLine>
            )}
            <SumLine label={texts.total} isTotal>
              {money(order.total)}
            </SumLine>
          </dl>
        </section>

        <section aria-labelledby="order-history-title" className="space-y-2">
          <h3 id="order-history-title" className="font-bold">
            {texts.history}
          </h3>
          <ol className="space-y-2 text-sm">
            {history.map((step) => (
              <li
                key={`${step.toStatus}-${step.changedAt}`}
                className="flex flex-wrap items-center gap-x-3 gap-y-1"
              >
                <StatusBadge status={step.toStatus} />
                <span>{formatDateTime(step.changedAt, t.dateLocale)}</span>
                <span className="text-muted">
                  {step.changedBy === null && texts.byCustomer}
                  {step.changedBy === '' && texts.byStaff}
                  {step.changedBy}
                </span>
                {step.reason && (
                  <span className="w-full">{reasonText(step)}</span>
                )}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </dialog>
  )
}

export default OrderDetails
