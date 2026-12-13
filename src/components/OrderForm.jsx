import { useState } from 'react'
import { placeOrder } from '../lib/backend/index.js'
import { rememberMyOrder } from '../lib/myOrders.js'
import { useBranchChoice } from '../branch/BranchChoiceContext.js'
import { useBranchLabel } from '../branch/useBranchLabel.js'
import { useCart } from '../cart/CartContext.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { getDeliveryAlternative } from '../lib/branchChoice.js'
import { getSendHintKey } from '../lib/branches.js'
import {
  formatFees,
  getDeliveryFee,
  getDistanceKm,
  getLocationUrl,
  getMissingAmount,
  getZone,
  reachesMinimum,
} from '../lib/delivery.js'
import { buildOrderMessage, buildWhatsAppUrl } from '../lib/orderMessage.js'
import { trackHash } from '../lib/routes.js'
import { buildOrderPayload, normalizePhone } from '../lib/orderValidation.js'
import { getChangeNotes, getMostToPay } from '../lib/payment.js'
import { formatPrice } from '../lib/price.js'
import { getDeliveryOffMessage } from '../lib/storeSettings.js'
import { fillIn } from '../lib/text.js'
import {
  useDelivery,
  useRefreshSettings,
  useStore,
} from '../settings/SettingsContext.js'
import DeliveryInfo from './DeliveryInfo.jsx'
import FreeDeliveryProgress from './FreeDeliveryProgress.jsx'
import {
  AlertIcon,
  CardIcon,
  CashIcon,
  ChatIcon,
  StoreIcon,
  TruckIcon,
} from './Icons.jsx'
import PickupOnlyNotice from './PickupOnlyNotice.jsx'
import ProductName from './ProductName.jsx'
import {
  BUTTON_ACCENT,
  BUTTON_MAIN,
  BUTTON_OUTLINE,
  TEXT_BUTTON,
} from './styles.js'

// The border darkens on hover; on focus it turns green and a soft ring fades in around it.
// py-2.5 makes the one-line fields 46px tall, easy to tap.
const INPUT =
  'mt-1 w-full rounded-xl border border-line bg-canvas px-3 py-2.5 transition duration-200 ease-out hover:border-muted focus:border-main-ink focus:ring-4 focus:ring-main-ink/15'

// A radio choice: the whole row can be clicked, and it is 44px tall for fingers. It gets a soft
// highlight under the pointer, and while pressed (active:) it lights up and shrinks a little,
// so a tap on a phone shows too. -mx-2 and px-2 give the highlight some room without moving the text.
const RADIO_LABEL =
  'group flex min-h-11 cursor-pointer items-center gap-2 -mx-2 rounded-lg px-2 transition duration-150 ease-out hover:bg-main-soft active:bg-main-soft motion-safe:active:scale-98 has-disabled:cursor-not-allowed has-disabled:text-muted'

const METHOD_ICONS = { delivery: TruckIcon, pickup: StoreIcon }
const PAYMENT_ICONS = { cash: CashIcon, card: CardIcon }

// One radio row of the form: the label, and an icon that hops under the pointer when there is one.
function RadioRow({ name, value, checked, onChange, Icon, children }) {
  return (
    <label className={RADIO_LABEL}>
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
        required
        className="size-4 accent-main-ink"
      />
      {Icon && (
        <Icon className="size-5 text-main-ink motion-safe:group-hover:animate-hop" />
      )}
      {children}
    </label>
  )
}

// One line of the order's sums: a label and an amount.
function SumLine({ label, children, isTotal = false }) {
  return (
    <div
      className={`flex justify-between gap-4 ${isTotal ? 'border-t border-line pt-2 text-lg font-bold' : 'text-sm'}`}
    >
      <dt>{label}</dt>
      <dd className={isTotal ? 'text-main-ink' : ''}>{children}</dd>
    </div>
  )
}

// The order part of the cart page: delivery or pickup and the branch (the visitor's choice, see
// BranchChoiceProvider.jsx), the sums with the delivery fee, how the customer pays (cash, with
// the change they need, or card), their details, and "Send order": it saves the order in the
// database (place_order), then opens WhatsApp with the whole order and its number for the chosen
// branch, and onSent shows the confirmation. Without an answer from the database the WhatsApp
// order still goes out, without a number; when the database refuses, the form says why.
function OrderForm({ onSent }) {
  const { t, language } = useLanguage()
  const branchLabel = useBranchLabel()
  // The store with the panel's settings on top, and the delivery rules of the chosen branch.
  const store = useStore()
  const { payment } = store
  const delivery = useDelivery()
  const refreshSettings = useRefreshSettings()
  // Only the products the chosen branch sells go into the sums and the order.
  const {
    availableLines: lines,
    extraItems,
    total,
    hasUnavailable,
    pickupOnlyLines,
    removePickupOnly,
  } = useCart()
  const { choice, branch, saveChoice, openChooser, customerLocation } =
    useBranchChoice()
  const [customer, setCustomer] = useState({
    name: '',
    phone: '',
    // The honeypot: a field people never see, so only robots fill it in (place_order refuses).
    website: '',
    district: '',
    payment: '',
    change: '',
    time: '',
    notes: '',
  })
  // The choice for which the customer asked for delivery from a branch that only offers pickup.
  // While it is still the current choice, the form shows why (PickupOnlyNotice.jsx); a new choice
  // (pickup, or another branch) is a new object, so the notice goes by itself.
  const [askedDeliveryFor, setAskedDeliveryFor] = useState(null)
  // While the database is asked (at most 6 seconds), and why it refused the last try.
  const [isSending, setIsSending] = useState(false)
  const [refusal, setRefusal] = useState(null)

  // Delivery only from a branch that delivers ("delivers": true in store.json).
  const branchDelivers = branch?.delivers === true
  const method =
    choice?.method === 'delivery' && branchDelivers ? 'delivery' : 'pickup'
  const isPickupOnly = askedDeliveryFor !== null && askedDeliveryFor === choice
  const isBelowMinimum =
    method === 'delivery' && !reachesMinimum(total, delivery)
  // Cartons and packs are never delivered: the customer removes them or picks the order up.
  const hasPickupOnlyItems = method === 'delivery' && pickupOnlyLines.length > 0

  // How far the customer is from the chosen branch, or null without a location.
  const { place } = customerLocation
  const distanceKm = place && branch ? getDistanceKm(place, branch) : null
  const isOutsideArea =
    method === 'delivery' &&
    distanceKm !== null &&
    !getZone(distanceKm, delivery)
  // The fee: a number, 0 when free, or null while it depends on the distance.
  const fee =
    method === 'delivery' ? getDeliveryFee({ total, distanceKm, delivery }) : 0

  const hasOrder = lines.length > 0 || extraItems.trim() !== ''
  const hasPricedItems = lines.some((line) => line.product.price !== null)
  // Never send orders to a made-up number: the button stays disabled until the
  // chosen branch has its real WhatsApp number (see src/lib/branches.js).
  const sendHintKey = getSendHintKey({
    branches: store.branches,
    branch,
    hasOrder,
    isPickupOnly,
    hasUnavailable,
    hasPickupOnlyItems,
    isBelowMinimum,
    isOutsideArea,
  })

  // Change is offered only for notes larger than what the customer pays at the door
  // (src/lib/payment.js). A note chosen before the cart grew past it counts as not chosen yet.
  const changeNotes = getChangeNotes(
    getMostToPay({ total, fee, delivery }),
    payment.changeNotes,
  )
  const change =
    customer.change === 'exact' || changeNotes.includes(Number(customer.change))
      ? customer.change
      : ''

  // Pickup or delivery changes the visitor's choice everywhere (the header shows it too).
  // Without a branch the chooser opens. Delivery from a branch that only offers pickup shows the
  // notice, with one tap to pickup or to the nearest branch that delivers.
  function chooseMethod(next) {
    if (!branch) {
      openChooser()
      return
    }
    if (next === 'delivery' && !branchDelivers) {
      setAskedDeliveryFor(choice)
      return
    }
    saveChoice({ method: next, branchId: branch.id })
  }

  // One handler for every field: the input's name says which value to update.
  function handleChange(event) {
    const { name, value } = event.target
    // A mobile number marked as wrong is checked again on the next send.
    if (name === 'phone') event.target.setCustomValidity('')
    setCustomer((current) => ({ ...current, [name]: value }))
  }

  function buildMessage(orderNumber, trackingUrl) {
    return buildOrderMessage({
      lines,
      extraItems,
      customer: { ...customer, method, change },
      branch: branchLabel(branch),
      // Only for delivery. The location goes into the message and nowhere else.
      delivery:
        method === 'delivery'
          ? {
              fee,
              fees: formatFees(delivery, language, t.currency),
              distanceKm,
              locationUrl: place && getLocationUrl(place),
            }
          : null,
      language,
      labels: t.order.message,
      units: t.products.units,
      currency: t.currency,
      orderNumber,
      trackingUrl,
    })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (isSending) return
    // The browser already checked the required fields; the mobile number needs our own check
    // (05…, +966…, Arabic digits), shown the same way as the browser's.
    const phoneField = event.currentTarget.elements.phone
    if (!normalizePhone(customer.phone)) {
      phoneField.setCustomValidity(t.order.phoneInvalid)
      phoneField.reportValidity()
      return
    }

    // Opened now, while the tap still counts as the customer's own: a window opened after
    // waiting for the database would be blocked as a popup. It gets its address below.
    const whatsAppWindow = window.open('', '_blank')
    setIsSending(true)
    setRefusal(null)
    const result = await placeOrder(
      buildOrderPayload({
        lines,
        extraItems,
        customer: { ...customer, change },
        method,
        branchId: branch.id,
        distanceKm: method === 'delivery' ? distanceKm : null,
        locationUrl:
          method === 'delivery' && place ? getLocationUrl(place) : null,
        language,
      }),
    )
    setIsSending(false)

    if (result.status === 'refused') {
      whatsAppWindow?.close()
      setRefusal(result.code)
      // The refusal may mean this page's settings are old (the minimum was raised, delivery was
      // switched off): ask again, so the form follows the database.
      refreshSettings()
      return
    }
    // Saved: the message carries the order number. No answer: it goes out without one.
    const orderNumber = result.status === 'saved' ? result.number : null
    // The tracking page's link (#/track/<number>?k=<token>), only for a saved order.
    const trackingHash =
      orderNumber && result.trackingToken
        ? trackHash(orderNumber, result.trackingToken)
        : null
    // "طلباتي" keeps it on this device: number, token, branch, total and time, nothing personal.
    if (trackingHash) {
      rememberMyOrder({
        number: orderNumber,
        token: result.trackingToken,
        branchId: branch.id,
        mode: method,
        total: Number(result.total),
        placedAt: new Date().toISOString(),
      })
    }
    const trackingUrl = trackingHash
      ? `${window.location.origin}${window.location.pathname}${trackingHash}`
      : null
    const whatsAppUrl = buildWhatsAppUrl(
      branch.whatsapp,
      buildMessage(orderNumber, trackingUrl),
    )
    if (whatsAppWindow) {
      // The WhatsApp page gets no way back into this one.
      whatsAppWindow.opener = null
      whatsAppWindow.location.href = whatsAppUrl
    }
    onSent({ orderNumber, whatsAppUrl, branch, trackingHash })
  }

  let feeText = t.order.message.freeDelivery
  if (fee === null) {
    feeText = fillIn(t.cart.feeByDistance, {
      fees: formatFees(delivery, language, t.currency),
    })
  } else if (fee > 0) feeText = formatPrice(fee, t.currency)

  return (
    <form
      onSubmit={handleSubmit}
      aria-labelledby="order-title"
      className="space-y-5 rounded-2xl bg-surface p-5 shadow-sm ring-1 ring-line"
    >
      <h2 id="order-title" className="text-xl font-bold">
        {t.order.title}
      </h2>

      <fieldset>
        <legend className="font-bold">{t.order.method}</legend>
        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
          {['delivery', 'pickup'].map((option) => (
            <RadioRow
              key={option}
              name="method"
              value={option}
              checked={(isPickupOnly ? 'delivery' : method) === option}
              onChange={() => chooseMethod(option)}
              Icon={METHOD_ICONS[option]}
            >
              {t.order.message[option]}
            </RadioRow>
          ))}
        </div>
      </fieldset>

      {/* The branch the order goes to, with a button to change it (the chooser). */}
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <p>
          <span className="text-muted">{t.order.branch}: </span>
          <span className="font-bold">
            {branch ? branchLabel(branch) : t.order.noBranch}
          </span>
        </p>
        <button
          type="button"
          onClick={openChooser}
          className={branch ? TEXT_BUTTON : `${BUTTON_OUTLINE} min-h-11 px-4`}
        >
          {branch ? t.branchBar.change : t.order.chooseBranchButton}
        </button>
      </div>

      {/* aria-live reads the notice as soon as it shows. */}
      <div aria-live="polite">
        {isPickupOnly && (
          <PickupOnlyNotice
            message={getDeliveryOffMessage(branch, language)}
            alternative={getDeliveryAlternative({
              branch,
              place,
              branches: store.branches,
              delivery,
            })}
            onPickup={() => chooseMethod('pickup')}
            onChooseBranch={(item) =>
              saveChoice({ method: 'delivery', branchId: item.id })
            }
          />
        )}
        {/* Delivery with cartons or packs in the cart: which ones, and the two ways out. */}
        {hasPickupOnlyItems && (
          <div className="space-y-3 rounded-2xl border border-line bg-canvas p-4 text-sm">
            <p className="flex items-start gap-2 font-bold">
              <StoreIcon className="mt-0.5 size-5 shrink-0 text-main-ink" />
              {t.cart.pickupOnly.note}
            </p>
            {/* The quantity has its own column, so a name that wraps never mixes with it. */}
            <ul className="space-y-1 ps-7">
              {pickupOnlyLines.map(({ product, quantity }) => (
                <li key={product.id} className="flex justify-between gap-3">
                  <ProductName product={product} />
                  <span className="shrink-0 font-bold">× {quantity}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => chooseMethod('pickup')}
                className={`${BUTTON_MAIN} min-h-11 px-4`}
              >
                {t.cart.pickupOnly.switch}
              </button>
              <button
                type="button"
                onClick={removePickupOnly}
                className={`${BUTTON_OUTLINE} min-h-11 px-4`}
              >
                {t.cart.pickupOnly.remove}
              </button>
            </div>
          </div>
        )}
      </div>

      {method === 'delivery' && (
        <div className="space-y-3">
          {/* The bar and the minimum only matter once something is in the cart. */}
          {hasPricedItems && <FreeDeliveryProgress total={total} />}
          {/* Why the order cannot be delivered yet: an icon and clear text, never color alone. */}
          {isBelowMinimum && hasOrder && (
            <div className="flex flex-wrap items-center gap-x-3 text-sm">
              <p id="minimum-hint" className="flex items-start gap-1.5">
                <AlertIcon className="mt-0.5 size-4 shrink-0" />
                {fillIn(t.order.delivery.minimum, {
                  minimum: formatPrice(delivery.minimumOrder, t.currency),
                  missing: formatPrice(
                    getMissingAmount(total, delivery.minimumOrder),
                    t.currency,
                  ),
                })}
              </p>
              <button
                type="button"
                onClick={() => chooseMethod('pickup')}
                className={TEXT_BUTTON}
              >
                {t.order.delivery.choosePickup}
              </button>
            </div>
          )}
          <DeliveryInfo
            total={total}
            distanceKm={distanceKm}
            customerLocation={customerLocation}
            branchLabel={branchLabel}
            onChooseBranch={(item) =>
              saveChoice({ method: 'delivery', branchId: item.id })
            }
            onChoosePickup={() => chooseMethod('pickup')}
          />
        </div>
      )}

      {/* The sums: only products with a price count (some are priced at the branch). */}
      {hasPricedItems && (
        <dl className="space-y-2">
          <SumLine label={t.cart.subtotal}>
            <span key={total} className="inline-block motion-safe:animate-roll">
              {formatPrice(total, t.currency)}
            </span>
          </SumLine>
          {method === 'delivery' && (
            <SumLine label={t.cart.deliveryFee}>{feeText}</SumLine>
          )}
          {/* While the fee depends on the distance, the total says it is before delivery. */}
          <SumLine
            label={fee === null ? t.cart.totalBeforeDelivery : t.cart.total}
            isTotal
          >
            {formatPrice(total + (fee ?? 0), t.currency)}
          </SumLine>
        </dl>
      )}
      {(hasPricedItems ||
        lines.some((line) => line.product.price === null)) && (
        <div className="-mt-3 space-y-1 text-sm text-muted">
          {hasPricedItems && <p>{t.cart.vatIncluded}</p>}
          {lines.some((line) => line.product.price === null) && (
            <p>{t.cart.unpricedNote}</p>
          )}
        </div>
      )}

      {/* Paid at the door. For cash the branch needs to know whether to bring change: only the
          notes larger than the order are offered. Both questions must be answered (required). */}
      <fieldset>
        <legend className="font-bold">{t.payment.title}</legend>
        <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1">
          {payment.methods.map((option) => (
            <RadioRow
              key={option}
              name="payment"
              value={option}
              checked={customer.payment === option}
              onChange={handleChange}
              Icon={PAYMENT_ICONS[option]}
            >
              {t.payment[option]}
            </RadioRow>
          ))}
        </div>
      </fieldset>
      {customer.payment === 'cash' && (
        <fieldset aria-describedby="change-note">
          <legend className="font-bold">{t.payment.change}</legend>
          <div className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2">
            <RadioRow
              name="change"
              value="exact"
              checked={change === 'exact'}
              onChange={handleChange}
            >
              {t.payment.exact}
            </RadioRow>
            {changeNotes.map((note) => (
              <RadioRow
                key={note}
                name="change"
                value={String(note)}
                checked={change === String(note)}
                onChange={handleChange}
              >
                {fillIn(t.payment.changeFrom, { note })}
              </RadioRow>
            ))}
          </div>
          <p id="change-note" className="mt-1 text-sm text-muted">
            {t.payment.notesNote}
          </p>
        </fieldset>
      )}

      <div>
        <label htmlFor="order-name">{t.order.name}</label>
        <input
          id="order-name"
          name="name"
          value={customer.name}
          onChange={handleChange}
          required
          autoComplete="name"
          className={INPUT}
        />
      </div>

      <div>
        <label htmlFor="order-phone">{t.order.phone}</label>
        {/* Numbers read left to right, also in Arabic (dir="ltr"); the number still sits on the
            same side as the other fields: the right in Arabic, the left in English. */}
        <input
          id="order-phone"
          name="phone"
          type="tel"
          inputMode="tel"
          dir="ltr"
          value={customer.phone}
          onChange={handleChange}
          required
          autoComplete="tel"
          placeholder={t.order.phonePlaceholder}
          aria-describedby="order-phone-hint"
          className={`${INPUT} ${language === 'ar' ? 'text-end' : 'text-start'}`}
        />
        <p id="order-phone-hint" className="mt-1 text-sm text-muted">
          {t.order.phoneHint}
        </p>
      </div>

      <div>
        <label htmlFor="order-district">{t.order.district}</label>
        <input
          id="order-district"
          name="district"
          value={customer.district}
          onChange={handleChange}
          required={method === 'delivery'}
          className={INPUT}
        />
      </div>

      <div>
        <label htmlFor="order-time">{t.order.time}</label>
        <input
          id="order-time"
          name="time"
          value={customer.time}
          onChange={handleChange}
          placeholder={t.order.timePlaceholder}
          className={INPUT}
        />
      </div>

      <div>
        <label htmlFor="order-notes">{t.order.notes}</label>
        <textarea
          id="order-notes"
          name="notes"
          value={customer.notes}
          onChange={handleChange}
          rows={2}
          className={INPUT}
        />
      </div>

      {/* The honeypot: hidden from people and screen readers, and out of the Tab order. */}
      <div aria-hidden="true" className="sr-only">
        <label htmlFor="order-website">{t.order.honeypot}</label>
        <input
          id="order-website"
          name="website"
          value={customer.website}
          onChange={handleChange}
          tabIndex={-1}
          autoComplete="off"
        />
      </div>

      <button
        type="submit"
        disabled={sendHintKey !== null || isSending}
        aria-describedby={sendHintKey ? 'send-hint' : undefined}
        className={`${BUTTON_ACCENT} w-full px-5 py-3`}
      >
        <ChatIcon className="size-5" />
        {isSending ? t.order.sending : t.order.send}
      </button>
      {/* Why the database refused the order: read out at once, with an icon, never color alone. */}
      <div role="alert">
        {refusal && (
          <p className="flex items-start gap-2 rounded-xl border border-line bg-canvas p-3 text-sm font-bold">
            <AlertIcon className="mt-0.5 size-5 shrink-0" />
            {t.order.errors[refusal] ?? t.order.errors.unknown}
          </p>
        )}
      </div>
      {/* Why the button is off. A warning never relies on color alone: an icon and clear text. */}
      {sendHintKey && (
        <p
          id="send-hint"
          className="flex items-start justify-center gap-1.5 text-center text-sm text-muted"
        >
          <AlertIcon className="mt-0.5 size-4 shrink-0" />
          {t.order[sendHintKey]}
        </p>
      )}
    </form>
  )
}

export default OrderForm
