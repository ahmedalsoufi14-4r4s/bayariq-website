import { useState } from 'react'
import {
  AlertIcon,
  CheckIcon,
  MapPinIcon,
  PhoneIcon,
  TruckIcon,
} from '../components/Icons.jsx'
import {
  BUTTON_ACCENT,
  BUTTON_MAIN,
  BUTTON_OUTLINE,
} from '../components/styles.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { getCallUrl } from '../lib/branches.js'
import {
  FAIL_NOTE_MAX,
  FAIL_REASONS,
  changeDue,
  failProblem,
  getDriverActions,
  isOpenForDriver,
  parseAmount,
  paymentProblem,
} from '../lib/driverSteps.js'
import { formatPrice } from '../lib/price.js'
import { fillIn } from '../lib/text.js'

// The driver's big fields: 18px text and 52px tall, easy to hit while standing at a door.
const FIELD =
  'mt-1 w-full rounded-xl border-2 border-line bg-canvas px-4 py-3 text-lg transition duration-200 ease-out focus:border-main-ink focus:ring-4 focus:ring-main-ink/15'
const BIG = 'min-h-14 px-5 text-lg font-bold'

// "2:30 م", with Western digits.
function formatTime(isoText, locale) {
  return new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(isoText))
}

// One line of the card: a small grey label over the value.
function Line({ label, children }) {
  return (
    <div>
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="text-lg font-bold">{children}</dd>
    </div>
  )
}

// A choice of two or four big radio buttons (payment method, failure reason).
function Choices({ name, legend, options, value, onChange }) {
  return (
    <fieldset>
      <legend className="text-lg font-bold">{legend}</legend>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className={`flex min-h-14 cursor-pointer items-center gap-2 rounded-xl border-2 px-3 text-lg font-bold transition duration-150 ease-out has-focus-visible:ring-4 has-focus-visible:ring-main-ink/30 ${
              value === option.value
                ? 'border-main-ink bg-main-soft text-main-ink'
                : 'border-line hover:border-muted'
            }`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
              className="size-5 accent-main-ink"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

// "تم التسليم": the payment is always recorded. The method starts as the customer chose it and
// the amount as the order's total; the driver changes either when the customer paid otherwise.
function DeliverForm({ order, onSubmit, onBack, isBusy }) {
  const { t } = useLanguage()
  const texts = t.driver.deliver
  const [method, setMethod] = useState(
    order.payment === 'card' ? 'card' : 'cash',
  )
  const [amountText, setAmountText] = useState(String(order.total))
  const [problem, setProblem] = useState(null)

  function handleSubmit(event) {
    event.preventDefault()
    const amount = parseAmount(amountText)
    const found = paymentProblem(method, amount)
    setProblem(found)
    if (!found) onSubmit(method, amount)
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-xl bg-canvas p-4 ring-1 ring-line"
    >
      <h3 className="text-xl font-bold">
        {fillIn(texts.title, { number: order.number })}
      </h3>
      <Choices
        name={`method-${order.id}`}
        legend={texts.method}
        value={method}
        onChange={setMethod}
        options={[
          { value: 'cash', label: t.driver.today.cash },
          { value: 'card', label: t.driver.today.card },
        ]}
      />
      <div>
        <label htmlFor={`amount-${order.id}`} className="text-lg font-bold">
          {texts.amount}
        </label>
        <input
          id={`amount-${order.id}`}
          inputMode="decimal"
          dir="ltr"
          value={amountText}
          onChange={(event) => setAmountText(event.target.value)}
          aria-describedby={`amount-hint-${order.id}`}
          aria-invalid={problem === 'invalid_amount' || undefined}
          className={FIELD}
        />
        <p id={`amount-hint-${order.id}`} className="mt-1 text-muted">
          {fillIn(texts.amountHint, {
            total: formatPrice(order.total, t.currency),
          })}
        </p>
      </div>
      {problem && (
        <p role="alert" className="flex items-start gap-2 font-bold">
          <AlertIcon className="mt-0.5 size-6 shrink-0" />
          {t.driver.errors[problem]}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="submit"
          disabled={isBusy}
          className={`${BUTTON_ACCENT} ${BIG}`}
        >
          {texts.confirm}
        </button>
        <button
          type="button"
          onClick={onBack}
          className={`${BUTTON_OUTLINE} ${BIG}`}
        >
          {texts.back}
        </button>
      </div>
    </form>
  )
}

// "تعذّر التسليم": a reason (and for "other" a short note); the order goes back to the branch.
function FailForm({ order, onSubmit, onBack, isBusy }) {
  const { t } = useLanguage()
  const texts = t.driver.fail
  const [reason, setReason] = useState(null)
  const [note, setNote] = useState('')
  const [problem, setProblem] = useState(null)

  function handleSubmit(event) {
    event.preventDefault()
    const found = failProblem(reason, note)
    setProblem(found)
    if (!found) onSubmit(reason, reason === 'other' ? note.trim() : null)
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-xl bg-canvas p-4 ring-1 ring-line"
    >
      <h3 className="text-xl font-bold">
        {fillIn(texts.title, { number: order.number })}
      </h3>
      <Choices
        name={`reason-${order.id}`}
        legend={texts.reason}
        value={reason}
        onChange={setReason}
        options={FAIL_REASONS.map((value) => ({
          value,
          label: texts.reasons[value],
        }))}
      />
      {reason === 'other' && (
        <div>
          <label htmlFor={`note-${order.id}`} className="text-lg font-bold">
            {texts.note}
          </label>
          <input
            id={`note-${order.id}`}
            value={note}
            maxLength={FAIL_NOTE_MAX}
            onChange={(event) => setNote(event.target.value)}
            aria-invalid={problem === 'reason_required' || undefined}
            className={FIELD}
          />
        </div>
      )}
      <p className="text-muted">{texts.help}</p>
      {problem && (
        <p role="alert" className="flex items-start gap-2 font-bold">
          <AlertIcon className="mt-0.5 size-6 shrink-0" />
          {t.driver.errors[problem]}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="submit"
          disabled={isBusy}
          className={`${BUTTON_MAIN} ${BIG}`}
        >
          {texts.confirm}
        </button>
        <button
          type="button"
          onClick={onBack}
          className={`${BUTTON_OUTLINE} ${BIG}`}
        >
          {texts.back}
        </button>
      </div>
    </form>
  )
}

// How the customer pays: "شبكة", "كاش، المبلغ مضبوط" or "كاش، يحتاج صرف من 500 ر.س" with the
// change to give back.
function paymentText(order, t) {
  const texts = t.driver.card
  if (order.payment === 'card') return texts.card
  if (!order.changeNote) return texts.cashExact
  const note = fillIn(texts.cashChange, {
    note: formatPrice(order.changeNote, t.currency),
  })
  const change = changeDue(order.changeNote, order.total)
  return change === null
    ? note
    : `${note} · ${fillIn(texts.changeDue, { amount: formatPrice(change, t.currency) })}`
}

// One order on the driver's screen. An open order shows the customer, the payment and the buttons
// for its next step; a finished one keeps only the number, the district, the total, the payment and
// the time (the database no longer gives the rest). onStep(action, ...values) runs a step and
// gives back true when it worked.
function DriverOrderCard({ order, onStep }) {
  const { t } = useLanguage()
  const texts = t.driver.card
  const actions = t.driver.actions
  // The form that is open: null, 'deliver' or 'fail'.
  const [form, setForm] = useState(null)
  const [isBusy, setIsBusy] = useState(false)
  const isOpen = isOpenForDriver(order.status)
  const money = (amount) => formatPrice(Number(amount), t.currency)
  const label = (action) =>
    fillIn(actions.label, { action: actions[action], number: order.number })

  async function run(action, ...values) {
    setIsBusy(true)
    const worked = await onStep(action, order, ...values)
    setIsBusy(false)
    if (worked) setForm(null)
  }

  return (
    <article
      aria-labelledby={`order-${order.id}`}
      className={`space-y-4 rounded-2xl bg-surface p-4 shadow-sm ring-1 ${
        order.status === 'out_for_delivery'
          ? 'ring-2 ring-main-ink'
          : 'ring-line'
      }`}
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={`order-${order.id}`} className="text-2xl font-bold">
          {fillIn(texts.title, { number: order.number })}
        </h3>
        <span className="flex items-center gap-1.5 rounded-full bg-main-soft px-3 py-1 font-bold text-main-ink">
          {order.status === 'out_for_delivery' && (
            <TruckIcon className="size-5" />
          )}
          {order.status === 'delivered' && <CheckIcon className="size-5" />}
          {order.status === 'delivery_failed' && (
            <AlertIcon className="size-5" />
          )}
          {t.driver.status[order.status]}
        </span>
      </header>

      <dl className="grid grid-cols-2 gap-3">
        {isOpen && <Line label={texts.customer}>{order.customerName}</Line>}
        <Line label={texts.district}>{order.district || texts.noDistrict}</Line>
        {isOpen && (
          <Line label={texts.items}>
            {fillIn(texts.itemsCount, { count: order.itemCount })}
            {order.hasExtraItems && (
              <span className="block text-base font-normal">
                {texts.extraItems}
              </span>
            )}
          </Line>
        )}
        <Line label={texts.total}>{money(order.total)}</Line>
        <div className="col-span-2">
          <Line label={texts.payment}>
            {isOpen || !order.paid
              ? paymentText(order, t)
              : fillIn(texts.paid, {
                  method: t.driver.today[order.paid.method],
                  amount: money(order.paid.amount),
                })}
          </Line>
        </div>
        {isOpen && order.preferredTime && (
          <Line label={texts.time}>{order.preferredTime}</Line>
        )}
        <Line label={texts.placedAt}>
          {formatTime(order.createdAt, t.dateLocale)}
        </Line>
        {isOpen && order.notes && (
          <div className="col-span-2">
            <Line label={texts.notes}>{order.notes}</Line>
          </div>
        )}
      </dl>

      {isOpen && !order.locationUrl && (
        <p className="flex items-start gap-2 text-muted">
          <MapPinIcon className="mt-0.5 size-5 shrink-0" />
          {texts.noLocation}
        </p>
      )}

      {isOpen && form === null && (
        <div className="grid grid-cols-2 gap-2">
          {order.customerPhone && (
            <a
              href={getCallUrl(order.customerPhone)}
              aria-label={label('call')}
              className={`${BUTTON_MAIN} ${BIG} gap-2`}
            >
              <PhoneIcon className="size-6" />
              {actions.call}
            </a>
          )}
          {order.locationUrl && (
            <a
              href={order.locationUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={label('map')}
              className={`${BUTTON_MAIN} ${BIG} gap-2`}
            >
              <MapPinIcon className="size-6" />
              {actions.map}
            </a>
          )}
          {getDriverActions(order.status).map((action) => (
            <button
              key={action}
              type="button"
              disabled={isBusy}
              aria-label={label(action)}
              onClick={() =>
                action === 'pickUp' ? run('pickUp') : setForm(action)
              }
              className={`${
                action === 'fail' ? BUTTON_OUTLINE : BUTTON_ACCENT
              } ${BIG} gap-2 col-span-2`}
            >
              {action === 'pickUp' && <TruckIcon className="size-6" />}
              {action === 'deliver' && <CheckIcon className="size-6" />}
              {action === 'fail' && <AlertIcon className="size-6" />}
              {actions[action]}
            </button>
          ))}
        </div>
      )}
      {form === 'deliver' && (
        <DeliverForm
          order={order}
          isBusy={isBusy}
          onBack={() => setForm(null)}
          onSubmit={(method, amount) => run('deliver', method, amount)}
        />
      )}
      {form === 'fail' && (
        <FailForm
          order={order}
          isBusy={isBusy}
          onBack={() => setForm(null)}
          onSubmit={(reason, note) => run('fail', reason, note)}
        />
      )}
    </article>
  )
}

export default DriverOrderCard
