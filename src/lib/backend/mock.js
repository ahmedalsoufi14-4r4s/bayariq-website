// A stand-in for the database, for the Playwright tests (built with VITE_BACKEND=mock, see
// .env.e2e). It answers like rest.js, checks orders with the same rules the site knows
// (src/lib/orderValidation.js), and keeps them in localStorage (mockOrders.js), where the
// in-memory panel (adminMock.js) finds them.
// A test can make it answer differently by saving "bayariq-mock-backend" in localStorage:
//   "offline"                    as if the database did not answer
//   "slow"                       answers after 1.5 seconds (to see "Sending…")
//   "refuse:item_not_available"  as if the database refused the order with that code
import store from '../../data/store.json'
import { getDeliveryFee, getZone } from '../delivery.js'
import { getOfferStatus, getSaudiToday } from '../offerSettings.js'
import { formatOrderNumber } from '../orderNumber.js'
import { normalizePhone, validateOrder } from '../orderValidation.js'
import { applyPublicSettings } from '../storeSettings.js'
import { readMockOrders, saveMockOrders } from './mockOrders.js'
import { branchDriver, readStaff } from './mockStaff.js'
import {
  readMockFeatured,
  readMockHidden,
  readMockImages,
  readMockOffers,
  readMockReviews,
  readMockSettings,
} from './mockSettings.js'

function testBehaviour() {
  try {
    return localStorage.getItem('bayariq-mock-backend') ?? ''
  } catch {
    return ''
  }
}

// The database prices an order from product_prices. The mock has no product data of its own, so
// it uses the copies of the products in the saved cart (bayariq-cart), which carry every branch's
// price.
function cartProducts() {
  try {
    const cart = JSON.parse(localStorage.getItem('bayariq-cart'))
    return new Map(cart.items.map(({ product }) => [product.id, product]))
  } catch {
    return new Map()
  }
}

function priceItems(order) {
  const products = cartProducts()
  return order.items.map(({ posCode, quantity }) => {
    const product = products.get(posCode)
    const unitPrice = product?.prices?.[order.branchId] ?? product?.price ?? 0
    return {
      posCode,
      name: product?.name ?? posCode,
      unit: product?.unit ?? 'piece',
      quantity,
      unitPrice,
      lineTotal: Math.round(unitPrice * quantity * 100) / 100,
      pickupOnly: product?.pickupOnly === true,
    }
  })
}

export async function placeOrder(order) {
  const behaviour = testBehaviour()
  if (behaviour === 'offline') return { status: 'offline' }
  if (behaviour === 'slow') {
    await new Promise((done) => setTimeout(done, 1500))
  }
  if (behaviour.startsWith('refuse:')) {
    return { status: 'refused', code: behaviour.slice(7), detail: null }
  }
  // Like place_order, it reads the branch's settings as saved in the panel on every order.
  const { branches } = applyPublicSettings(store, await getPublicSettings())
  const branch = branches.find((item) => item.id === order.branchId)
  const [code] = validateOrder(order, branch)
  if (code) return { status: 'refused', code, detail: null }

  const orders = readMockOrders()
  const number = formatOrderNumber(branch.orderCode, 1001 + orders.length)
  const items = priceItems(order)
  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0)
  // The checks of place_order that need the prices and the branch's rules: the minimum order, and
  // a place farther than the last zone.
  if (order.mode === 'delivery') {
    const { delivery } = branch
    if (subtotal < delivery.minimumOrder) {
      return { status: 'refused', code: 'below_minimum', detail: null }
    }
    if (order.distanceKm !== null && !getZone(order.distanceKm, delivery)) {
      return { status: 'refused', code: 'too_far', detail: null }
    }
  }
  const deliveryFee =
    order.mode === 'delivery'
      ? getDeliveryFee({
          total: subtotal,
          distanceKm: order.distanceKm,
          delivery: branch.delivery,
        })
      : 0
  const now = new Date().toISOString()
  // 64 random hex digits, like orders.tracking_token.
  const trackingToken = Array.from(crypto.getRandomValues(new Uint8Array(32)))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
  orders.push({
    id: crypto.randomUUID(),
    number,
    trackingToken,
    // Like the trigger on orders: a delivery goes to the branch's driver who is on.
    driverId:
      order.mode === 'delivery'
        ? branchDriver(readStaff(), order.branchId)
        : null,
    branchId: order.branchId,
    mode: order.mode,
    status: 'new',
    cancelReason: null,
    customerName: order.name,
    customerPhone: normalizePhone(order.phone),
    district: order.district || null,
    preferredTime: order.time || null,
    notes: order.notes || null,
    extraItems: order.extraItems || null,
    payment: order.payment,
    changeNote: order.change === 'exact' ? null : order.change,
    locationUrl: order.locationUrl,
    distanceKm: order.distanceKm,
    subtotal,
    deliveryFee,
    total: subtotal + (deliveryFee ?? 0),
    language: order.language,
    createdAt: now,
    updatedAt: now,
    items,
    history: [
      {
        fromStatus: null,
        toStatus: 'new',
        reason: null,
        changedBy: null,
        changedAt: now,
      },
    ],
  })
  saveMockOrders(orders)
  return {
    status: 'saved',
    number,
    total: subtotal + (deliveryFee ?? 0),
    trackingToken,
  }
}

// Like track_order: the status and its times, only with the order's own token.
// Quicker than the real one (rest.js), so the browser tests see a change at once.
export const TRACK_REFRESH_MS = 1000

export async function trackOrder(number, token) {
  if (testBehaviour() === 'offline') return { status: 'offline' }
  const order = readMockOrders().find(
    (item) => item.number === number && item.trackingToken === token,
  )
  if (!order) return { status: 'notFound' }
  return {
    status: 'found',
    order: {
      number: order.number,
      branchId: order.branchId,
      mode: order.mode,
      status: order.status,
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
      steps: order.history.map((step) => ({
        status: step.toStatus,
        at: step.changedAt,
      })),
    },
  }
}

// The address of an offer's picture: the one the panel's mock kept (a data address), or nothing.
export function offerImageSrc(path) {
  return readMockImages()[path] ?? null
}

// What the panel saved (adminMock.js), in the shape of get_public_settings(): the branches'
// settings, the offers running today (the last day counts, Saudi date), and the featured lists.
// null while nothing was saved: the site then uses its static files, as when the database does
// not answer.
export async function getPublicSettings() {
  const saved = Object.entries(readMockSettings())
  const offers = readMockOffers()
  const featured = readMockFeatured()
  const hidden = readMockHidden()
  const reviews = readMockReviews()
  if (
    saved.length === 0 &&
    offers === null &&
    featured === null &&
    hidden === null &&
    reviews === null
  ) {
    return null
  }

  const today = getSaudiToday()
  return {
    branches: saved.map(([id, settings]) => ({ id, ...settings })),
    offers: (offers ?? [])
      .filter((offer) => getOfferStatus(offer, today) === 'running')
      .map((offer) => ({
        id: offer.id,
        title_ar: offer.titleAr,
        title_en: offer.titleEn,
        details_ar: offer.detailsAr,
        details_en: offer.detailsEn,
        image: offer.image ?? null,
        startsOn: offer.startsOn,
        validUntil: offer.endsOn,
        branchIds: offer.branchIds,
        items: offer.items.map((code) => ({
          id: code,
          category: offer.itemCategories[code] ?? null,
        })),
      })),
    featured: featured ?? {},
    hidden: hidden ?? {},
    reviews: Object.fromEntries(
      Object.entries(reviews ?? {}).map(([code, answer]) => [
        code,
        { decision: answer.decision, name: answer.name ?? null },
      ]),
    ),
  }
}
