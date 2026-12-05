import { getBranchLabel, getCallUrl } from './branches.js'
import { BRANCH_TOPICS, TOPICS, findProducts } from './chatQuestions.js'
import { getMaxKm } from './delivery.js'
import { formatDate, getActiveOffers } from './offers.js'
import { formatPaymentMethods } from './payment.js'
import { isPlaceholder } from './placeholder.js'
import { formatPrice } from './price.js'
import { getDeliveryOffMessage } from './storeSettings.js'
import { fillIn } from './text.js'

// Builds the chat helper's answers, using only the site's data: store.json, offers.json and the
// products loaded so far. A detail that is still NEEDS-AHMED (or missing) is never shown: the
// answer says it is coming soon. See chatQuestions.js for the question objects.
//
// context is { store, offers, products, featured, t, language, now }: the store and the offers
// as the site shows them (the panel's changes applied), the products (featured ones first), the
// featured products of the chosen branch (optional: without them, the products marked featured),
// the texts of the current language (ar.json or en.json), 'ar' or 'en', and today's date.

// At most this many products in one answer. The search page shows them all.
export const MAX_PRODUCTS = 5

// The chips under the greeting and under a reply that did not understand: one per topic.
export const TOPIC_CHIPS = TOPICS.map((topic) => ({ topic }))

// The chip under every final answer: it brings the topic chips back.
const MORE_QUESTIONS = [{ topic: 'menu' }]

// Reads a bilingual field, like LanguageProvider's localize: ('address', 'ar') -> address_ar.
function localize(item, field, language) {
  return item[`${field}_${language}`]
}

// True when a detail is filled in: not a NEEDS-AHMED placeholder and not empty.
function isKnown(value) {
  return (
    value !== undefined &&
    value !== null &&
    value !== '' &&
    !isPlaceholder(value)
  )
}

// Keeps a phone number in its own left-to-right run inside Arabic text, so "012 345 6789"
// never shows its groups in reverse order. The two marks around it are invisible.
function leftToRight(text) {
  return `\u2066${text}\u2069`
}

// "فرع الحمدانية" or "Al Hamdaniyah branch", with its own store name in front for a branch with
// another name on its sign (getBranchLabel in branches.js).
function branchLabel(branch, { store, t, language }) {
  return getBranchLabel({
    branch,
    store,
    template: t.contact.branch,
    language,
  })
}

// "كاش أو شبكة" or "Cash or Card", or null while the payment rules are not in store.json.
function paymentMethods({ store, t, language }) {
  const methods = store.payment?.methods
  if (!Array.isArray(methods) || methods.length === 0) return null
  return formatPaymentMethods(methods, t.payment, language)
}

// "50 أو 100 أو 200 أو 500": the notes a branch gives change for.
function changeNotes({ store, language }) {
  const list = new Intl.ListFormat(language, { type: 'disjunction' })
  return list.format((store.payment?.changeNotes ?? []).map(String))
}

// A button to message the branch on WhatsApp, only when it has a real number.
function whatsAppLinks(branch, name, t) {
  if (!isKnown(branch.whatsapp)) return []
  return [
    {
      type: 'whatsapp',
      href: `https://wa.me/${branch.whatsapp}`,
      label: fillIn(t.chat.messageBranch, { branch: name }),
    },
  ]
}

// "Which branch?" with one chip per branch. For "branches" it first says how many there are.
function askForBranch(topic, { store, t }) {
  const text =
    topic === 'branches'
      ? fillIn(t.chat.branchList, { count: store.branches.length })
      : t.chat.whichBranch
  return {
    text,
    chips: store.branches.map((branch) => ({ topic, branchId: branch.id })),
  }
}

function hoursAnswer(branch, name, { t, language }) {
  const links = whatsAppLinks(branch, name, t)
  if (!Array.isArray(branch.hours) || branch.hours.length === 0) {
    return { text: fillIn(t.chat.hoursComingSoon, { branch: name }), links }
  }
  return {
    text: fillIn(t.chat.hours, { branch: name }),
    list: branch.hours.map(
      (row) =>
        `${localize(row, 'days', language)}: ${localize(row, 'time', language)}`,
    ),
    links,
  }
}

function locationAnswer(branch, name, { t, language }) {
  const address = localize(branch, 'address', language)
  const mapLinks = isKnown(branch.mapsUrl)
    ? [{ type: 'map', href: branch.mapsUrl, label: t.contact.openInMaps }]
    : []
  return {
    text: isKnown(address)
      ? fillIn(t.chat.address, { branch: name, address })
      : fillIn(t.chat.addressComingSoon, { branch: name }),
    links: [...mapLinks, ...whatsAppLinks(branch, name, t)],
  }
}

// The delivery rules as rows: the fee and the time of each zone, the minimum order, free
// delivery, the hours, how to pay, and that cartons and packs are for pickup only. rules are the
// zones, minimum and free amount of the branch asked about (its `delivery`, saved in the panel);
// the hours of delivery are the store's, from store.json.
function deliveryRules(context, rules) {
  const { store, t, language } = context
  const delivery = { ...store.delivery, ...rules }
  const price = (amount) => formatPrice(amount, t.currency)
  const methods = paymentMethods(context)
  return [
    ...delivery.zones.map((zone, index) =>
      index === 0
        ? fillIn(t.chat.deliveryZone, {
            km: zone.maxKm,
            fee: price(zone.fee),
            time: localize(zone, 'time', language),
          })
        : fillIn(t.chat.deliveryNextZone, {
            from: delivery.zones[index - 1].maxKm,
            km: zone.maxKm,
            fee: price(zone.fee),
            time: localize(zone, 'time', language),
          }),
    ),
    fillIn(t.chat.deliveryMinimum, { minimum: price(delivery.minimumOrder) }),
    fillIn(t.chat.deliveryFree, { amount: price(delivery.freeFrom) }),
    ...delivery.hours.map((row) =>
      fillIn(t.chat.deliveryHours, {
        days: localize(row, 'days', language),
        time: localize(row, 'time', language),
      }),
    ),
    ...(methods ? [fillIn(t.chat.deliveryPayment, { methods })] : []),
    t.chat.deliveryCartons,
  ]
}

// "delivers" is true or false in store.json; anything else means it is not known yet.
function deliveryAnswer(branch, name, context) {
  const { store, t } = context
  const links = whatsAppLinks(branch, name, t)
  if (branch.delivers === true) {
    const rules = branch.delivery ?? store.delivery
    return {
      text: fillIn(t.chat.delivers, { branch: name }),
      list: deliveryRules(context, rules),
      note: fillIn(t.chat.deliveryTooFar, { km: getMaxKm(rules) }),
      links,
    }
  }
  if (branch.delivers === false) {
    // The sentence the branch's staff saved, or the usual one.
    const saved = getDeliveryOffMessage(branch, context.language)
    return {
      text: saved
        ? `${name}: ${saved}`
        : fillIn(t.chat.noDelivery, { branch: name }),
      links,
    }
  }
  return { text: fillIn(t.chat.deliveryComingSoon, { branch: name }), links }
}

function contactAnswer(branch, name, { t }) {
  const hasPhone = isKnown(branch.phone)
  const links = whatsAppLinks(branch, name, t)
  if (!hasPhone && links.length === 0) {
    return { text: fillIn(t.chat.contactComingSoon, { branch: name }) }
  }
  if (hasPhone) {
    links.push({
      type: 'call',
      href: getCallUrl(branch.phone),
      label: fillIn(t.chat.callBranch, { branch: name }),
    })
  }
  return {
    text: fillIn(t.chat.contact, { branch: name }),
    list: hasPhone
      ? [fillIn(t.chat.phone, { phone: leftToRight(branch.phone) })]
      : undefined,
    links,
  }
}

// The steps of the cart and the order form, and a note while no branch has WhatsApp yet.
function orderAnswer({ store, t }) {
  const takesOrders = store.branches.some((branch) => isKnown(branch.whatsapp))
  return {
    text: t.chat.orderIntro,
    steps: t.chat.orderSteps.map((step) =>
      fillIn(step, { send: t.order.send }),
    ),
    note: takesOrders ? undefined : t.order.whatsappComingSoon,
    showCart: true,
  }
}

// Cash or card on delivery or pickup, and for cash the notes the branch gives change for.
function paymentAnswer(context) {
  const { store, t } = context
  const methods = paymentMethods(context)
  if (!methods) return { text: t.chat.paymentComingSoon }
  return {
    text: fillIn(t.chat.payment, { methods }),
    note: store.payment.methods.includes('cash')
      ? fillIn(t.chat.paymentChange, { notes: changeNotes(context) })
      : undefined,
  }
}

// How many days, and only with the invoice ("returnDays" in store.json).
function returnsAnswer({ store, t }) {
  if (!isKnown(store.returnDays)) return { text: t.chat.returnsComingSoon }
  return { text: fillIn(t.chat.returns, { days: store.returnDays }) }
}

// Only offers that have not ended, soonest ending first (like the offers section). Without any,
// the answer says they are coming soon.
function offersAnswer({ offers, t, language, now }) {
  const activeOffers = getActiveOffers(offers, now)
  if (activeOffers.length === 0) return { text: t.chat.noOffers }
  return {
    text: t.chat.offers,
    list: activeOffers.map((offer) =>
      fillIn(t.chat.offerLine, {
        title: localize(offer, 'title', language),
        date: formatDate(offer.validUntil, t.dateLocale),
      }),
    ),
  }
}

// A few of the featured products, as examples of what the store sells.
function featuredAnswer({ products, featured: chosen, t }) {
  const featured = chosen ?? products.filter((product) => product.featured)
  if (featured.length === 0) return { text: t.products.loadFailed }
  return {
    text: t.chat.featured,
    products: featured.slice(0, MAX_PRODUCTS),
    note: t.chat.moreFeatured,
  }
}

// A product that is not on the list can still be ordered: the cart has a box for it.
function productsAnswer(query, { products, t }) {
  const found = findProducts(query ?? '', products)
  if (found.length === 0) {
    return {
      text: fillIn(t.chat.noProducts, { extraItems: t.order.extraItems }),
      showCart: true,
    }
  }
  return {
    text: t.chat.products,
    products: found.slice(0, MAX_PRODUCTS),
    note: found.length > MAX_PRODUCTS ? t.chat.moreProducts : undefined,
  }
}

// The answer to a question about a topic, or null for greetings, thanks and the like.
function topicAnswer(question, branch, context) {
  const name = branch && branchLabel(branch, context)
  switch (question.topic) {
    case 'hours':
      return hoursAnswer(branch, name, context)
    case 'branches':
      return locationAnswer(branch, name, context)
    case 'delivery':
      return deliveryAnswer(branch, name, context)
    case 'contact':
      return contactAnswer(branch, name, context)
    case 'order':
      return orderAnswer(context)
    case 'offers':
      return offersAnswer(context)
    case 'social':
      return { text: context.t.chat.social }
    case 'payment':
      return paymentAnswer(context)
    case 'returns':
      return returnsAnswer(context)
    case 'featured':
      return featuredAnswer(context)
    case 'products':
      return productsAnswer(question.query, context)
    default:
      return null
  }
}

// The answer to one question. It has a text, and can also have:
//   list or steps: rows under the text, as bullets or as numbered steps
//   note: a smaller line after them
//   links: buttons that open WhatsApp, a phone call or Google Maps: { type, href, label }
//   products: products to show with an "Add to cart" button
//   showCart: true for an "Open the cart" button
//   chips: the questions the visitor can tap next
export function buildAnswer(question, context) {
  const { store, t } = context
  const branch = store.branches.find((item) => item.id === question.branchId)

  if (BRANCH_TOPICS.includes(question.topic) && !branch) {
    return askForBranch(question.topic, context)
  }

  const answer = topicAnswer(question, branch, context)
  if (answer) return { ...answer, chips: MORE_QUESTIONS }

  // A greeting, a thank you, "other questions", or a question the helper did not understand:
  // a short reply and the topic chips again.
  const text = ['greeting', 'menu', 'thanks'].includes(question.topic)
    ? t.chat[question.topic]
    : t.chat.unknown
  return { text, chips: TOPIC_CHIPS }
}

// The words on a chip, and in the visitor's bubble after tapping it:
// the branch for a branch chip ("فرع الحمدانية"), otherwise the topic ("أوقات العمل").
export function getQuestionLabel(question, context) {
  const { store, t } = context
  const branch = store.branches.find((item) => item.id === question.branchId)
  if (branch) return branchLabel(branch, context)
  if (question.topic === 'menu') return t.chat.moreQuestions
  return t.chat.topics[question.topic]
}
