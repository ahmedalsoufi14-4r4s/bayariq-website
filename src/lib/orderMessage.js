import { getEstimatedTotal } from './cart.js'
import { formatDistance } from './delivery.js'
import { formatPrice } from './price.js'
import { fillIn } from './text.js'

// Keeps an Arabic product name in its own right-to-left run, so an English line around it stays
// left to right. The two marks around it are invisible.
function isolate(text) {
  return `\u2068${text}\u2069`
}

// The delivery lines: the fee (or the possible fees, when the branch has to confirm it), the total
// with the fee, the distance, and the link to the customer's place on Google Maps.
// delivery is { fee, fees, distanceKm, locationUrl }: fee is null when it is not known yet, and
// distanceKm and locationUrl are null when the customer did not share their location.
function deliveryLines({ delivery, total, language, labels, currency }) {
  const { fee, fees, distanceKm, locationUrl } = delivery
  const lines = []

  if (fee === null) {
    lines.push(`${labels.deliveryFee} ${fillIn(labels.feeToConfirm, { fees })}`)
  } else if (fee === 0) {
    lines.push(`${labels.deliveryFee} ${labels.freeDelivery}`)
  } else {
    lines.push(`${labels.deliveryFee} ${formatPrice(fee, currency)}`)
    lines.push(
      `${labels.totalWithDelivery} ${formatPrice(total + fee, currency)}`,
    )
  }
  if (distanceKm !== null) {
    const distance = formatDistance(distanceKm, language)
    lines.push(fillIn(labels.distance, { distance }))
  }
  if (locationUrl) lines.push(`${labels.location} ${locationUrl}`)
  return lines
}

// How the customer pays at the door: "الدفع: شبكة", "الدفع: كاش، المبلغ مضبوط" or
// "الدفع: كاش، يحتاج صرف من 500 ريال". change is 'exact' or the note to give change for.
function paymentLine({ payment, change }, labels) {
  if (payment === 'card') return `${labels.payment} ${labels.card}`
  const cash =
    change === 'exact'
      ? labels.cashExact
      : fillIn(labels.cashChange, { note: change })
  return `${labels.payment} ${cash}`
}

// Builds the WhatsApp order text in the current language.
// labels are the "order.message" texts from ar.json or en.json, and units the "products.units".
// branch is the chosen branch as text, like "فرع الحمدانية", in case branches share a number.
// delivery is null for pickup (see deliveryLines above).
// customer.payment is 'cash' or 'card', and for cash customer.change says about change (see
// paymentLine above). Empty optional fields (phone, district, time, notes) are left out.
// orderNumber is the number the database gave the order ("MH-1024"), or null when it did not
// answer: the order then goes out without one, as before.
// trackingUrl is the link to the order's tracking page (#/track/<number>?k=<token>), or null; it
// ends the message, so the customer finds it again in their own chat.
export function buildOrderMessage({
  lines,
  extraItems,
  customer,
  branch,
  delivery,
  language,
  labels,
  units,
  currency,
  orderNumber = null,
  trackingUrl = null,
}) {
  const message = [labels.greeting]
  if (orderNumber) message.push(`${labels.orderNumber} ${orderNumber}`)
  // A delivery never carries cartons and packs (pickupOnly): the cart asks to remove them or to
  // pick the order up before it can be sent, and this keeps them out of the message anyway.
  const orderLines = delivery
    ? lines.filter((line) => !line.product.pickupOnly)
    : lines

  if (orderLines.length > 0) {
    message.push('', labels.items)
    for (const { product, quantity } of orderLines) {
      const price =
        product.price === null
          ? ''
          : ` = ${formatPrice(product.price * quantity, currency)}`
      message.push(
        `- ${isolate(product.name)} (${units[product.unit]}) × ${quantity}${price}`,
      )
    }
  }

  if (extraItems.trim() !== '') {
    message.push('', labels.extraItems, extraItems.trim())
  }

  const total = getEstimatedTotal(orderLines)
  if (orderLines.some((line) => line.product.price !== null)) {
    const note = orderLines.some((line) => line.product.price === null)
      ? ` ${labels.pricedOnly}`
      : ''
    // The prices already include 15% VAT, and the message says so next to the total.
    message.push(
      '',
      `${labels.total} ${formatPrice(total, currency)} ${labels.vatIncluded}${note}`,
    )
  }

  message.push('', `${labels.branch} ${branch}`)
  message.push(`${labels.name} ${customer.name.trim()}`)
  if ((customer.phone ?? '').trim() !== '') {
    message.push(`${labels.phone} ${customer.phone.trim()}`)
  }
  if (customer.district.trim() !== '') {
    message.push(`${labels.district} ${customer.district.trim()}`)
  }
  message.push(`${labels.method} ${labels[customer.method]}`)
  if (delivery) {
    message.push(
      ...deliveryLines({ delivery, total, language, labels, currency }),
    )
  }
  if (customer.payment) message.push(paymentLine(customer, labels))
  if (customer.time.trim() !== '') {
    message.push(`${labels.time} ${customer.time.trim()}`)
  }
  if (customer.notes.trim() !== '') {
    message.push(`${labels.notes} ${customer.notes.trim()}`)
  }
  if (trackingUrl) message.push('', `${labels.track} ${trackingUrl}`)

  return message.join('\n')
}

// encodeURIComponent turns spaces, new lines and Arabic letters into a safe link.
export function buildWhatsAppUrl(number, message) {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`
}
