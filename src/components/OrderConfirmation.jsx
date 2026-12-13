import { useEffect, useRef } from 'react'
import { useBranchLabel } from '../branch/useBranchLabel.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { fillIn } from '../lib/text.js'
import Link from '../router/Link.jsx'
import CopyButton from './CopyButton.jsx'
import { ChatIcon, CheckIcon, TruckIcon } from './Icons.jsx'
import { BUTTON_MAIN, BUTTON_OUTLINE, CARD } from './styles.js'

// What the cart page shows once the order is sent: its number (when the database saved it), that
// WhatsApp opened with the order for the branch, a button to open WhatsApp again (in case the
// browser did not, or the customer closed it), and a way back to the shop.
// sent is { orderNumber (or null), whatsAppUrl, branch, trackingHash (or null) }: with a
// tracking link, a button opens the order's tracking page (TrackPage.jsx), and a line says the
// order stays in «طلباتي» on this device (MyOrdersPage.jsx). The number has a copy button.
function OrderConfirmation({ sent }) {
  const { t } = useLanguage()
  const branchLabel = useBranchLabel()
  const heading = useRef(null)
  const texts = t.order.confirmation
  const branch = branchLabel(sent.branch)

  // Screen readers and keyboards start at the news, not at the top of the page.
  useEffect(() => {
    heading.current?.focus()
  }, [])

  return (
    <section
      aria-labelledby="confirmation-title"
      className={`${CARD} mx-auto mt-6 max-w-xl space-y-4 p-6 text-center`}
    >
      <CheckIcon className="mx-auto size-12 rounded-full bg-main-soft p-2.5 text-main-ink motion-safe:card-active:animate-hop" />
      <h2
        id="confirmation-title"
        ref={heading}
        tabIndex={-1}
        className="text-2xl font-bold focus:outline-none"
      >
        {sent.orderNumber ? texts.title : texts.readyTitle}
      </h2>
      {sent.orderNumber && (
        <div className="space-y-2">
          <p>
            <span className="block text-sm text-muted">{texts.number}</span>
            {/* The number reads left to right, also in Arabic: "MH-1024". */}
            <span dir="ltr" className="text-3xl font-bold text-main-ink">
              {sent.orderNumber}
            </span>
          </p>
          <CopyButton text={sent.orderNumber} />
        </div>
      )}
      <p>{fillIn(sent.orderNumber ? texts.saved : texts.ready, { branch })}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <a
          href={sent.whatsAppUrl}
          target="_blank"
          rel="noopener noreferrer"
          className={`${BUTTON_MAIN} min-h-11 px-5`}
        >
          <ChatIcon className="size-5" />
          {texts.openWhatsApp}
        </a>
        {sent.trackingHash && (
          <Link
            to={sent.trackingHash}
            className={`${BUTTON_OUTLINE} min-h-11 px-5`}
          >
            <TruckIcon className="size-5" />
            {texts.track}
          </Link>
        )}
        <Link to="#/" className={`${BUTTON_OUTLINE} min-h-11 px-5`}>
          {texts.continue}
        </Link>
      </div>
      {sent.trackingHash && (
        <p className="text-sm text-muted">
          {texts.myOrdersBefore}
          <Link
            to="#/orders"
            className="font-bold text-main-ink underline underline-offset-4 hover:decoration-2"
          >
            {texts.myOrdersLink}
          </Link>
          {texts.myOrdersAfter}
        </p>
      )}
    </section>
  )
}

export default OrderConfirmation
