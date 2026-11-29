import { useState } from 'react'
import { useCart } from '../cart/CartContext.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { getItemCount } from '../lib/cart.js'
import { formatDate } from '../lib/offers.js'
import { fillIn } from '../lib/text.js'
import { useRouter } from '../router/RouterContext.js'
import { CheckIcon, RepeatIcon } from './Icons.jsx'
import { BUTTON_MAIN, CARD } from './styles.js'

// "اطلب طلبك السابق": the last order sent on WhatsApp, with a button that puts its products in
// the cart again. On the home page the button then opens the cart (goToCart); on the cart page
// a small confirmation slides in instead. Nothing shows before a first order.
// Like every box it lifts and glows under the pointer, and its arrows turn.
function ReorderCard({ goToCart = false }) {
  const { t } = useLanguage()
  const { lastOrder, reorder } = useCart()
  const { navigate } = useRouter()
  const [isAdded, setIsAdded] = useState(false)
  if (!lastOrder) return null

  function orderAgain() {
    reorder()
    if (goToCart) navigate('#/cart')
    else setIsAdded(true)
  }

  return (
    <section
      aria-labelledby="reorder-title"
      className={`flex flex-wrap items-center gap-x-4 gap-y-3 p-4 ${CARD}`}
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-main-soft text-main-ink motion-safe:card-active:animate-spin-once">
        <RepeatIcon className="size-7" />
      </span>
      <div className="min-w-40 flex-1">
        <h2 id="reorder-title" className="font-bold">
          {t.reorder.title}
        </h2>
        <p className="text-sm text-muted">
          {fillIn(t.reorder.summary, {
            count: getItemCount(lastOrder.items),
            date: formatDate(lastOrder.sentOn, t.dateLocale),
          })}
        </p>
      </div>
      <button
        type="button"
        onClick={orderAgain}
        className={`${BUTTON_MAIN} min-h-11 grow px-5 sm:grow-0`}
      >
        <RepeatIcon className="size-5" />
        {t.reorder.button}
      </button>
      {isAdded && (
        <p
          role="status"
          className="flex w-full items-center gap-1.5 text-sm font-bold text-main-ink motion-safe:animate-appear"
        >
          <CheckIcon className="size-5" />
          {t.reorder.added}
        </p>
      )}
    </section>
  )
}

export default ReorderCard
