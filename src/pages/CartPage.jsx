import { useState } from 'react'
import { useBranchChoice } from '../branch/BranchChoiceContext.js'
import { useBranchLabel } from '../branch/useBranchLabel.js'
import { useCart } from '../cart/CartContext.js'
import Breadcrumbs from '../components/Breadcrumbs.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { AlertIcon, CartIcon } from '../components/Icons.jsx'
import OrderConfirmation from '../components/OrderConfirmation.jsx'
import OrderForm from '../components/OrderForm.jsx'
import PageTitle from '../components/PageTitle.jsx'
import PickupOnlyBadge from '../components/PickupOnlyBadge.jsx'
import ProductImage from '../components/ProductImage.jsx'
import ProductName from '../components/ProductName.jsx'
import QuantityStepper from '../components/QuantityStepper.jsx'
import ReorderCard from '../components/ReorderCard.jsx'
import {
  BUTTON_MAIN,
  BUTTON_OUTLINE,
  TEXT_BUTTON,
} from '../components/styles.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { formatPrice, formatProductPrice } from '../lib/price.js'
import { productHash } from '../lib/routes.js'
import { fillIn } from '../lib/text.js'
import { useLoadCategories } from '../products/useLoadCategories.js'
import Link from '../router/Link.jsx'
import { usePageTitle } from '../router/usePageTitle.js'

// The border darkens on hover; on focus it turns green and a soft ring fades in around it.
const TEXTAREA =
  'mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2.5 transition duration-200 ease-out hover:border-muted focus:border-main-ink focus:ring-4 focus:ring-main-ink/15'

// One product in the cart: its picture and name (both lead to its page), the unit and the price
// for this quantity, the − quantity + buttons, and Remove. A product the chosen branch does not
// sell says so instead of a price (an icon and text, never color alone), next to Remove. Cartons
// and packs carry the "pickup only" badge.
function CartLine({ product, quantity, isAvailable }) {
  const { t } = useLanguage()
  const { changeQuantity, remove } = useCart()

  return (
    <li className="flex gap-3 py-4">
      <Link
        to={productHash(product)}
        tabIndex={-1}
        aria-hidden="true"
        className="shrink-0"
      >
        <ProductImage
          product={product}
          className="size-20 rounded-xl ring-1 ring-line"
        />
      </Link>
      <div className="min-w-0 flex-1">
        <p className="font-bold">
          <Link
            to={productHash(product)}
            className="underline-offset-4 hover:underline"
          >
            <ProductName product={product} />
          </Link>
        </p>
        {product.pickupOnly && <PickupOnlyBadge className="my-1" />}
        {isAvailable ? (
          <p className="text-sm text-muted">
            {/* A price per kilo already says "للكيلو": no unit before it. */}
            {product.unit !== 'kg' && `${t.products.units[product.unit]} · `}
            {formatProductPrice(product, t)}
          </p>
        ) : (
          <p className="flex items-center gap-1.5 text-sm font-bold">
            <AlertIcon className="size-4 shrink-0" />
            {t.cart.unavailable.badge}
          </p>
        )}
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <QuantityStepper
            product={product}
            quantity={quantity}
            onChange={(next) => changeQuantity(product, next)}
            look="outline"
          />
          {isAvailable && product.price !== null && (
            <p
              key={quantity}
              className="font-bold text-main-ink motion-safe:animate-roll"
            >
              {formatPrice(product.price * quantity, t.currency)}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => remove(product)}
          aria-label={`${t.cart.remove} ${product.name}`}
          className={TEXT_BUTTON}
        >
          {t.cart.remove}
        </button>
      </div>
    </li>
  )
}

// The cart page (#/cart): the products with their quantities, a box for things that are not on
// the list, and the order form with the sums and "Send order via WhatsApp". Opening it loads
// the categories of the cart's products, so a cart saved days ago shows today's prices. Once the
// order is sent, the page shows its confirmation instead (OrderConfirmation.jsx).
function CartPage() {
  const { t } = useLanguage()
  const {
    lines,
    count,
    extraItems,
    setExtraItems,
    clear,
    hasUnavailable,
    removeUnavailable,
    finishOrder,
  } = useCart()
  // The order just sent ({ orderNumber, whatsAppUrl, branch }), or null.
  const [sent, setSent] = useState(null)
  const { branch } = useBranchChoice()
  const branchLabel = useBranchLabel()
  useLoadCategories(lines.map((line) => line.product.category))
  usePageTitle(t.cart.title)

  function handleSent(order) {
    finishOrder()
    setSent(order)
  }

  if (sent) {
    return (
      <div className="mx-auto max-w-6xl px-4 pt-2 pb-16">
        <Breadcrumbs items={[{ label: t.cart.title }]} />
        <PageTitle>{t.cart.title}</PageTitle>
        <OrderConfirmation sent={sent} />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pt-2 pb-16">
      <Breadcrumbs items={[{ label: t.cart.title }]} />
      <PageTitle>{t.cart.title}</PageTitle>
      {count > 0 && (
        <p className="mt-1 text-sm text-muted">
          {fillIn(t.cart.itemCount, { count })}
        </p>
      )}

      <div className="mt-6 grid items-start gap-8 lg:grid-cols-[1fr_26rem]">
        <section aria-label={t.cart.items} className="space-y-6">
          <ReorderCard />
          {lines.length === 0 ? (
            <EmptyState Icon={CartIcon} text={t.cart.empty}>
              <Link to="#/" className={`${BUTTON_MAIN} px-5 py-2`}>
                {t.cart.browse}
              </Link>
            </EmptyState>
          ) : (
            <>
              {/* After a change of branch: what it does not sell, and one tap to take it out. */}
              {hasUnavailable && branch && (
                <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-4 text-sm">
                  <p className="flex flex-1 items-start gap-2">
                    <AlertIcon className="mt-0.5 size-5 shrink-0 text-main-ink" />
                    {fillIn(t.cart.unavailable.note, {
                      branch: branchLabel(branch),
                    })}
                  </p>
                  <button
                    type="button"
                    onClick={removeUnavailable}
                    className={`${BUTTON_OUTLINE} min-h-11 px-4`}
                  >
                    {t.cart.unavailable.removeAll}
                  </button>
                </div>
              )}
              <ul className="divide-y divide-line rounded-2xl bg-surface px-4 shadow-sm ring-1 ring-line">
                {lines.map(({ product, quantity, isAvailable }) => (
                  <CartLine
                    key={product.id}
                    product={product}
                    quantity={quantity}
                    isAvailable={isAvailable}
                  />
                ))}
              </ul>
            </>
          )}

          <div>
            <label htmlFor="extra-items" className="font-bold">
              {t.order.extraItems}
            </label>
            <textarea
              id="extra-items"
              value={extraItems}
              onChange={(event) => setExtraItems(event.target.value)}
              rows={2}
              placeholder={t.order.extraItemsPlaceholder}
              className={TEXTAREA}
            />
          </div>

          {(lines.length > 0 || extraItems !== '') && (
            <button type="button" onClick={clear} className={TEXT_BUTTON}>
              {t.cart.clear}
            </button>
          )}
        </section>

        <OrderForm onSent={handleSent} />
      </div>
    </div>
  )
}

export default CartPage
