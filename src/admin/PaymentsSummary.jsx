import { useEffect, useState } from 'react'
import { AlertIcon, CashIcon, CheckIcon } from '../components/Icons.jsx'
import { BUTTON_MAIN, BUTTON_OUTLINE } from '../components/styles.js'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { getPaymentsSummary, handOverCash } from '../lib/backend/admin.js'
import { getSaudiToday } from '../lib/calendar.js'
import { cashWaiting, totalOfDay } from '../lib/payments.js'
import { formatPrice } from '../lib/price.js'
import { fillIn } from '../lib/text.js'
import { INPUT } from './fields.js'
import { formatDateTime } from './format.js'
import MessageArea from './MessageArea.jsx'
import Question from './Question.jsx'

// One number of the day in a tile: "كاش", 150.00 ر.س, "3 طلب".
function Tile({ label, amount, count }) {
  const { t } = useLanguage()
  return (
    <div className="rounded-xl bg-canvas p-3 ring-1 ring-line">
      <p className="text-sm text-muted">{label}</p>
      <p className="text-xl font-bold">{formatPrice(amount, t.currency)}</p>
      <p className="text-sm text-muted">
        {fillIn(t.admin.payments.orders, { count })}
      </p>
    </div>
  )
}

// The payments of delivered orders, a card of its own at the top of the Orders screen: the day's
// cash and card, then each driver's cash that has not reached the branch yet with "تم التسليم
// للفرع" (after a question), and folded under "التفاصيل" each branch's numbers and who took which
// cash when. A manager sees today; an owner every branch and any day. refreshKey changes when an
// order changes, so a new delivery shows without reloading.
function PaymentsSummary({ staff, refreshKey }) {
  const { t, localize } = useLanguage()
  const texts = t.admin.payments
  const isOwner = staff.role === 'owner'
  const today = getSaudiToday()
  const [date, setDate] = useState(today)
  // Raised to load again after a hand-over or "Try again".
  const [reloadCount, setReloadCount] = useState(0)
  // { key, summary, failed }: while key differs from the current one, it is loading.
  const [loaded, setLoaded] = useState({ key: null, summary: null })
  const [question, setQuestion] = useState(null)
  const [message, setMessage] = useState(null)
  const money = (amount) => formatPrice(Number(amount), t.currency)
  const key = `${date}#${refreshKey}#${reloadCount}`

  useEffect(() => {
    let isCurrent = true
    getPaymentsSummary(date === today ? null : date)
      .catch(() => ({ ok: false, code: 'offline' }))
      .then((result) => {
        if (!isCurrent) return
        setLoaded({
          key,
          summary: result.ok ? result.summary : null,
          failed: !result.ok,
        })
      })
    return () => {
      isCurrent = false
    }
  }, [date, today, key])

  async function handOver({ branchId, driver }) {
    setQuestion(null)
    const result = await handOverCash(branchId, driver.driverId)
    if (!result.ok) {
      setMessage({
        tone: 'error',
        text: t.admin.errors[result.code] ?? t.admin.errors.unknown,
      })
      return
    }
    setMessage({
      tone: 'done',
      text: fillIn(texts.handedOver, {
        amount: money(result.amount),
        name: driver.name,
      }),
    })
    setReloadCount((count) => count + 1)
  }

  const branchName = (id) => {
    const branch = store.branches.find((item) => item.id === id)
    return branch ? localize(branch, 'district') : id
  }
  const summary = loaded.summary
  const total = totalOfDay(summary)
  const waiting = cashWaiting(summary)
  const hasDrivers = summary?.branches.some(
    (branch) => branch.drivers.length > 0,
  )
  const title =
    date === today ? texts.title : fillIn(texts.titleOfDay, { date })

  return (
    <section
      aria-labelledby="payments-title"
      className="space-y-4 rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-line"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2
          id="payments-title"
          className="flex items-center gap-2 text-xl font-bold"
        >
          <CashIcon className="size-6 text-main-ink" />
          {title}
        </h2>
        {isOwner && (
          <div className="w-44">
            <label htmlFor="payments-date" className="text-sm">
              {texts.date}
            </label>
            <input
              id="payments-date"
              type="date"
              value={date}
              max={today}
              onChange={(event) => setDate(event.target.value || today)}
              className={INPUT}
            />
          </div>
        )}
      </div>
      <MessageArea message={message} />
      {loaded.failed && (
        <div className="flex flex-wrap items-center gap-3">
          <p className="flex flex-1 items-start gap-2 font-bold">
            <AlertIcon className="mt-0.5 size-5 shrink-0" />
            {texts.loadFailed}
          </p>
          <button
            type="button"
            onClick={() => setReloadCount((count) => count + 1)}
            className={`${BUTTON_OUTLINE} min-h-11 px-4`}
          >
            {t.admin.errors.retry}
          </button>
        </div>
      )}
      {!summary && !loaded.failed && <p>{t.admin.loading}</p>}
      {summary && (
        <>
          <div className="grid grid-cols-2 gap-2 sm:max-w-md">
            <Tile
              label={texts.cash}
              amount={total.cash}
              count={total.cashCount}
            />
            <Tile
              label={texts.card}
              amount={total.card}
              count={total.cardCount}
            />
          </div>

          {/* The one thing to do here: the drivers' cash that has not reached the branch. */}
          {waiting.length > 0 && (
            <ul aria-label={texts.drivers} className="space-y-2">
              {waiting.map(({ branchId, driver }) => {
                const isAsking =
                  question?.branchId === branchId &&
                  question.driver.driverId === driver.driverId
                return (
                  <li
                    key={`${branchId}-${driver.driverId}`}
                    className="space-y-2 rounded-xl p-3 ring-1 ring-line"
                  >
                    <p className="flex items-start gap-2 font-bold">
                      <AlertIcon className="mt-0.5 size-5 shrink-0" />
                      {fillIn(texts.waitingWith, {
                        name: driver.name,
                        amount: money(driver.waiting),
                      })}
                    </p>
                    {isOwner && (
                      <p className="text-sm text-muted">
                        {fillIn(texts.branch, { branch: branchName(branchId) })}
                      </p>
                    )}
                    {!isAsking && (
                      <button
                        type="button"
                        aria-label={fillIn(texts.handOverLabel, {
                          name: driver.name,
                        })}
                        onClick={() => {
                          setMessage(null)
                          setQuestion({ branchId, driver })
                        }}
                        className={`${BUTTON_MAIN} min-h-11 px-5`}
                      >
                        {texts.handOver}
                      </button>
                    )}
                    {isAsking && (
                      <Question
                        text={fillIn(texts.handOverQuestion, {
                          name: driver.name,
                          amount: money(driver.waiting),
                        })}
                        yes={texts.handOverYes}
                        no={texts.handOverNo}
                        onYes={() => handOver(question)}
                        onNo={() => setQuestion(null)}
                      />
                    )}
                  </li>
                )
              })}
            </ul>
          )}
          {waiting.length === 0 && hasDrivers && (
            <p className="flex items-start gap-2">
              <CheckIcon className="mt-0.5 size-5 shrink-0 text-main-ink" />
              {texts.nothingWaiting}
            </p>
          )}
          {!hasDrivers && <p className="text-muted">{texts.noDrivers}</p>}

          {/* Each branch's numbers, each driver's cash of the day and who took which cash when. */}
          <details className="rounded-xl ring-1 ring-line">
            <summary className="flex min-h-11 cursor-pointer items-center px-3 font-bold">
              {texts.details}
            </summary>
            <div className="space-y-5 border-t border-line p-3">
              {summary.branches.map((branch) => (
                <section
                  key={branch.branchId}
                  aria-labelledby={`payments-${branch.branchId}`}
                  className="space-y-2"
                >
                  <h3 id={`payments-${branch.branchId}`} className="font-bold">
                    {fillIn(texts.branch, {
                      branch: branchName(branch.branchId),
                    })}
                  </h3>
                  <p>
                    {fillIn(texts.summary, {
                      cash: money(branch.cash.amount),
                      card: money(branch.card.amount),
                    })}
                  </p>
                  {Number(branch.cash.count) + Number(branch.card.count) ===
                    0 && <p className="text-sm text-muted">{texts.empty}</p>}
                  {branch.drivers.map((driver) => (
                    <p key={driver.driverId} className="text-sm">
                      {fillIn(texts.cashOfDay, {
                        name: driver.name,
                        amount: money(driver.cashOfDay),
                      })}
                      {Number(driver.waiting) === 0 &&
                        ` · ${fillIn(texts.allHandedOver, { name: driver.name })}`}
                    </p>
                  ))}
                  {branch.handovers.length > 0 && (
                    <>
                      <h4 className="text-sm font-bold">{texts.handovers}</h4>
                      <ul className="space-y-1 text-sm">
                        {branch.handovers.map((handover) => (
                          <li key={`${handover.driverId}-${handover.at}`}>
                            {fillIn(texts.handoverLine, {
                              amount: money(handover.amount),
                              driver:
                                branch.drivers.find(
                                  (item) => item.driverId === handover.driverId,
                                )?.name ?? texts.someone,
                              by: handover.by || texts.someone,
                              time: formatDateTime(handover.at, t.dateLocale),
                            })}
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                </section>
              ))}
              <p className="text-sm text-muted">{texts.note}</p>
            </div>
          </details>
        </>
      )}
    </section>
  )
}

export default PaymentsSummary
