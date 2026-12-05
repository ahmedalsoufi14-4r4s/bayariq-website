// A stand-in for the database, for the Playwright tests (built with VITE_BACKEND=mock, see
// .env.e2e). It answers like rest.js, checks orders with the same rules the site knows
// (src/lib/orderValidation.js), and keeps them in localStorage (mockOrders.js), where the
// in-memory panel (adminMock.js) finds them.
// A test can make it answer differently by saving "bayariq-mock-backend" in localStorage:
//   "offline"                    as if the database did not answer
//   "slow"                       answers after 1.5 seconds (to see "Sending…")
//   "refuse:item_not_available"  as if the database refused the order with that code
import store from '../../data/store.json'
import { getDeliveryFee } from '../delivery.js'
import { formatOrderNumber } from '../orderNumber.js'
import { normalizePhone, validateOrder } from '../orderValidation.js'
import { readMockOrders, saveMockOrders } from './mockOrders.js'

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
  const branch = store.branches.find((item) => item.id === order.branchId)
  const [code] = validateOrder(order, branch)
  if (code) return { status: 'refused', code, detail: null }

  const orders = readMockOrders()
  const number = formatOrderNumber(branch.orderCode, 1001 + orders.length)
  const items = priceItems(order)
  const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0)
  const deliveryFee =
    order.mode === 'delivery'
      ? getDeliveryFee({
          total: subtotal,
          distanceKm: order.distanceKm,
          delivery: store.delivery,
        })
      : 0
  const now = new Date().toISOString()
  orders.push({
    id: crypto.randomUUID(),
    number,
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
  return { status: 'saved', number, total: subtotal + (deliveryFee ?? 0) }
}

// No runtime settings yet: the site uses its static files, as when the database does not answer.
export async function getPublicSettings() {
  return null
}
