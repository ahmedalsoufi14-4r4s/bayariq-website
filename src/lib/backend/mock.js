// A stand-in for the database, for the Playwright tests (built with VITE_BACKEND=mock, see
// .env.e2e). It answers like rest.js, keeps orders in memory, and checks orders with the same
// rules the site knows (src/lib/orderValidation.js).
// A test can make it answer differently by saving "bayariq-mock-backend" in localStorage:
//   "offline"                 as if the database did not answer
//   "refuse:item_not_available"  as if the database refused the order with that code
import store from '../../data/store.json'
import { formatOrderNumber } from '../orderNumber.js'
import { validateOrder } from '../orderValidation.js'

let nextNumber = 1001
export const mockOrders = []

function testBehaviour() {
  try {
    return localStorage.getItem('bayariq-mock-backend') ?? ''
  } catch {
    return ''
  }
}

export async function placeOrder(order) {
  const behaviour = testBehaviour()
  if (behaviour === 'offline') return { status: 'offline' }
  if (behaviour.startsWith('refuse:')) {
    return { status: 'refused', code: behaviour.slice(7), detail: null }
  }
  const branch = store.branches.find((item) => item.id === order.branchId)
  const [code] = validateOrder(order, branch)
  if (code) return { status: 'refused', code, detail: null }
  const number = formatOrderNumber(branch.orderCode, nextNumber)
  nextNumber += 1
  mockOrders.push({ ...order, number })
  return { status: 'saved', number, total: null }
}

// No runtime settings yet: the site uses its static files, as when the database does not answer.
export async function getPublicSettings() {
  return null
}
