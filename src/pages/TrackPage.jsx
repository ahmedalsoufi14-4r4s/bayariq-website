import { useEffect, useState } from 'react'
import { useBranchLabel } from '../branch/useBranchLabel.js'
import EmptyState from '../components/EmptyState.jsx'
import {
  AlertIcon,
  CheckIcon,
  ClockIcon,
  PhoneIcon,
  SearchIcon,
  ShieldIcon,
} from '../components/Icons.jsx'
import PageTitle from '../components/PageTitle.jsx'
import { BUTTON_MAIN, BUTTON_OUTLINE } from '../components/styles.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { TRACK_REFRESH_MS, trackOrder } from '../lib/backend/index.js'
import { getCallUrl } from '../lib/branches.js'
import {
  getTrackingSteps,
  isTrackingFinal,
  isTrackingToken,
} from '../lib/orderTracking.js'
import { isPlaceholder } from '../lib/placeholder.js'
import { fillIn } from '../lib/text.js'
import Link from '../router/Link.jsx'
import { usePageTitle } from '../router/usePageTitle.js'
import { useStore } from '../settings/SettingsContext.js'

// "5 ديسمبر، 2:30 م", in the page's language with Western digits.
function formatTime(isoText, locale) {
  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(isoText))
}

// The customer's tracking page, #/track/<number>?k=<token>, linked from the WhatsApp message and
// the confirmation. It shows only the status, the number, the branch and the times: track_order
// checks the token and never gives a name, a phone, an address or the items. The page asks again
// every TRACK_REFRESH_MS (and when the tab comes back) until the order is finished.
function TrackPage({ route }) {
  const { t } = useLanguage()
  const texts = t.track
  usePageTitle(texts.title)
  const number = route.params.number ?? ''
  const token = route.query.k ?? ''
  const hasToken = isTrackingToken(token)
  // { key, status: 'found' | 'notFound' | 'offline', order }: loading while key differs.
  const [result, setResult] = useState({ key: null })
  const key = `${number}#${token}`

  useEffect(() => {
    if (!hasToken) return undefined
    let isCurrent = true
    let timer = null

    async function ask() {
      clearTimeout(timer)
      const answer = await trackOrder(number, token)
      if (!isCurrent) return
      setResult({ key, ...answer })
      // A finished order or a wrong link no longer changes: stop asking.
      const done =
        answer.status === 'notFound' ||
        (answer.status === 'found' && isTrackingFinal(answer.order.status))
      if (!done) timer = setTimeout(ask, TRACK_REFRESH_MS)
    }

    // Back from another tab or app: ask at once instead of waiting for the timer.
    function onVisible() {
      if (document.visibilityState === 'visible') ask()
    }

    ask()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      isCurrent = false
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [hasToken, number, token, key])

  const isLoading = hasToken && result.key !== key
  const isNotFound = !hasToken || result.status === 'notFound'

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <PageTitle>{texts.title}</PageTitle>
      <div className="mt-6 space-y-4">
        {isLoading && (
          <p role="status" className="text-muted">
            {texts.loading}
          </p>
        )}
        {!isLoading && isNotFound && (
          <EmptyState Icon={SearchIcon} text={texts.notFound}>
            <Link to="#/" className={`${BUTTON_MAIN} px-5 py-2`}>
              {texts.backToShop}
            </Link>
          </EmptyState>
        )}
        {!isLoading && result.status === 'offline' && (
          <p
            role="status"
            className="flex items-start gap-2 rounded-xl bg-surface p-4 ring-1 ring-line"
          >
            <AlertIcon className="mt-0.5 size-5 shrink-0" />
            {texts.offline}
          </p>
        )}
        {!isLoading && result.order && !isNotFound && (
          <TrackedOrder order={result.order} />
        )}
        <p className="flex items-start gap-2 text-sm text-muted">
          <ShieldIcon className="mt-0.5 size-5 shrink-0" />
          {texts.privacy}
        </p>
      </div>
    </div>
  )
}

// The order's card: number, branch, time, the steps and the branch's phone.
function TrackedOrder({ order }) {
  const { t } = useLanguage()
  const texts = t.track
  const store = useStore()
  const branchLabel = useBranchLabel()
  const branch = store.branches.find((item) => item.id === order.branchId)
  const { steps, notice } = getTrackingSteps(
    order.mode,
    order.status,
    order.steps,
  )
  const canCall = branch && branch.phone && !isPlaceholder(branch.phone)
  const time = (iso) => formatTime(iso, t.dateLocale)

  return (
    <section className="card space-y-5 rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-line">
      <dl className="grid gap-3 sm:grid-cols-3">
        <div>
          <dt className="text-sm text-muted">{texts.number}</dt>
          <dd className="text-xl font-bold" dir="ltr">
            {order.number}
          </dd>
        </div>
        {branch && (
          <div>
            <dt className="text-sm text-muted">{texts.branch}</dt>
            <dd className="font-bold">{branchLabel(branch)}</dd>
          </div>
        )}
        <div>
          <dt className="text-sm text-muted">{texts.placedAt}</dt>
          <dd className="font-bold">{time(order.createdAt)}</dd>
        </div>
      </dl>

      {notice && (
        <p
          role="status"
          className="flex items-start gap-2 rounded-xl bg-canvas p-4 font-bold ring-1 ring-line"
        >
          <AlertIcon className="mt-0.5 size-5 shrink-0 text-accent" />
          {notice === 'cancelled' ? texts.cancelled : texts.deliveryFailed}
        </p>
      )}

      {steps.length > 0 && (
        <ol className="space-y-3" aria-live="polite">
          {steps.map((step) => (
            <li
              key={step.status}
              aria-current={step.state === 'current' ? 'step' : undefined}
              className={`flex items-center gap-3 rounded-xl p-3 ring-1 ${
                step.state === 'current'
                  ? 'bg-main-soft ring-main-ink'
                  : 'ring-line'
              }`}
            >
              <span
                className={`flex size-10 shrink-0 items-center justify-center rounded-full ${
                  step.state === 'todo'
                    ? 'bg-canvas text-muted ring-1 ring-line'
                    : 'bg-main text-on-main'
                }`}
              >
                {step.state === 'done' ? (
                  <CheckIcon className="size-5" />
                ) : (
                  <ClockIcon className="size-5" />
                )}
              </span>
              <span className="flex-1">
                <span
                  className={`block font-bold ${step.state === 'todo' ? 'text-muted' : ''}`}
                >
                  {texts.steps[step.status]}
                </span>
                <span className="block text-sm text-muted">
                  {texts.state[step.state]}
                  {step.at && ` · ${time(step.at)}`}
                </span>
              </span>
            </li>
          ))}
        </ol>
      )}

      <p className="text-sm text-muted">
        {isTrackingFinal(order.status)
          ? fillIn(texts.updatedAt, { time: time(order.updatedAt) })
          : texts.live}
      </p>

      <div className="flex flex-wrap gap-3">
        {canCall && (
          <a
            href={getCallUrl(branch.phone)}
            className={`${BUTTON_MAIN} min-h-11 gap-2 px-5`}
          >
            <PhoneIcon className="size-5" />
            {texts.callBranch}
          </a>
        )}
        <Link to="#/" className={`${BUTTON_OUTLINE} min-h-11 px-5`}>
          {texts.backToShop}
        </Link>
      </div>
    </section>
  )
}

export default TrackPage
