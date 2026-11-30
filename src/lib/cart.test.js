import { describe, expect, it } from 'vitest'
import {
  addItem,
  copyProduct,
  getAvailableLines,
  getCartLines,
  getEstimatedTotal,
  getItemCount,
  getQuantity,
  mergeItems,
  removeItem,
  setQuantity,
} from './cart.js'

const milk = {
  id: '1030757',
  name: 'حليب',
  category: 'dairy',
  price: 4.5,
  unit: 'piece',
}
const bread = {
  id: '0040876',
  name: 'خبز',
  category: 'sweets',
  price: null,
  unit: 'piece',
}
const rice = {
  id: '1090253',
  name: 'رز',
  category: 'tea-coffee',
  price: 32.95,
  unit: 'kg',
}

describe('addItem', () => {
  it('adds a new product with quantity 1, then counts up', () => {
    const once = addItem([], milk)
    expect(once).toEqual([{ product: milk, quantity: 1 }])
    expect(addItem(once, milk)).toEqual([{ product: milk, quantity: 2 }])
  })

  it('adds several at once, for a new product and for one already in the cart', () => {
    const three = addItem([], milk, 3)
    expect(three).toEqual([{ product: milk, quantity: 3 }])
    expect(addItem(three, milk, 2)).toEqual([{ product: milk, quantity: 5 }])
  })

  it('keeps the order the products were added in', () => {
    const items = addItem(addItem(addItem([], rice), bread), milk)
    expect(items.map((item) => item.product.id)).toEqual([
      rice.id,
      bread.id,
      milk.id,
    ])
  })

  it('copies only what the cart needs', () => {
    const [item] = addItem([], { ...milk, searchText: 'حليب', featured: true })
    expect(item.product).toEqual(milk)
  })

  it('keeps the "pickup only" mark of cartons and packs', () => {
    const [item] = addItem([], { ...milk, pickupOnly: true })
    expect(item.product.pickupOnly).toBe(true)
  })

  it('does not change the old cart', () => {
    const items = addItem([], milk)
    addItem(items, milk)
    expect(items).toEqual([{ product: milk, quantity: 1 }])
  })
})

describe('mergeItems', () => {
  it('adds the quantities of the last order and puts new products at the end', () => {
    const cart = [{ product: milk, quantity: 1 }]
    const lastOrder = [
      { product: rice, quantity: 2 },
      { product: milk, quantity: 3 },
    ]
    expect(mergeItems(cart, lastOrder)).toEqual([
      { product: milk, quantity: 4 },
      { product: rice, quantity: 2 },
    ])
    expect(cart).toEqual([{ product: milk, quantity: 1 }])
  })
})

describe('getQuantity, setQuantity and removeItem', () => {
  const items = addItem(addItem([], milk), rice)

  it('reads the quantity, 0 for a product that is not in the cart', () => {
    expect(getQuantity(items, milk.id)).toBe(1)
    expect(getQuantity(items, 'other')).toBe(0)
  })

  it('sets a new quantity', () => {
    expect(getQuantity(setQuantity(items, milk.id, 5), milk.id)).toBe(5)
  })

  it('removes the product at quantity 0', () => {
    expect(setQuantity(items, milk.id, 0)).toEqual([
      { product: rice, quantity: 1 },
    ])
  })

  it('removes a product', () => {
    expect(removeItem(items, rice.id)).toEqual([{ product: milk, quantity: 1 }])
  })
})

describe('getCartLines', () => {
  const items = addItem(addItem([], rice), milk)

  it('shows the saved products while their categories have not loaded', () => {
    expect(getCartLines(items, {})).toEqual([
      { product: rice, quantity: 1, isAvailable: true },
      { product: milk, quantity: 1, isAvailable: true },
    ])
  })

  it('uses today’s price once the category has loaded', () => {
    const cheaperMilk = { ...milk, price: 4 }
    const [, line] = getCartLines(items, { dairy: [cheaperMilk] })
    expect(line.product.price).toBe(4)
  })

  it('leaves out a product that is no longer in its category', () => {
    expect(getCartLines(items, { dairy: [] })).toEqual([
      { product: rice, quantity: 1, isAvailable: true },
    ])
  })
})

describe('getCartLines when the branch changes', () => {
  // Almarai milk 2.85 L and Nido: their prices in the branch files of 29 Nov (VAT included).
  const almarai = {
    id: '1030757',
    name: 'حليب المراعي طازج 2.85 لتر',
    category: 'dairy',
    unit: 'piece',
    prices: { 'kilo-14': 16.5, 'al-hamdaniyah': 16.5, 'al-harazat': 16.5 },
  }
  const nido = {
    id: '1030021',
    name: 'حليب نيدو بودرة 1800 جم',
    category: 'dairy',
    unit: 'piece',
    prices: {
      'kilo-14': 69,
      'al-hamdaniyah': 69,
      'al-mahamid': 69,
      'al-harazat': 72,
    },
  }
  // Added in Kilo 14: the cart keeps a copy with every branch's price.
  const items = [
    { product: copyProduct({ ...almarai, price: 16.5 }), quantity: 2 },
    { product: copyProduct({ ...nido, price: 69 }), quantity: 1 },
  ]

  it('keeps the prices of every branch in the saved copy', () => {
    expect(items[1].product.prices['al-harazat']).toBe(72)
  })

  it('takes the price of the new branch, without loading anything', () => {
    const lines = getCartLines(items, {}, 'al-harazat')
    expect(lines.map((line) => line.product.price)).toEqual([16.5, 72])
    expect(getEstimatedTotal(lines)).toBe(105)
  })

  it('flags what the new branch does not sell, and leaves it out of the total', () => {
    const lines = getCartLines(items, { dairy: [almarai, nido] }, 'al-mahamid')
    expect(lines.map((line) => [line.product.id, line.isAvailable])).toEqual([
      ['1030757', false],
      ['1030021', true],
    ])
    const available = getAvailableLines(lines)
    expect(available).toHaveLength(1)
    expect(getEstimatedTotal(available)).toBe(69)
  })
})

describe('getItemCount and getEstimatedTotal', () => {
  const lines = [
    { product: milk, quantity: 2 },
    { product: bread, quantity: 1 },
    { product: rice, quantity: 3 },
  ]

  it('counts every unit', () => {
    expect(getItemCount(lines)).toBe(6)
  })

  it('adds up priced products only and rounds to 2 decimals', () => {
    expect(getEstimatedTotal(lines)).toBe(107.85)
  })

  it('is 0 when nothing has a price', () => {
    expect(getEstimatedTotal([{ product: bread, quantity: 4 }])).toBe(0)
  })
})
