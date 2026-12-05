import { useEffect, useState } from 'react'
import { useBranchChoice } from '../branch/BranchChoiceContext.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import {
  addItem,
  getAvailableLines,
  getCartLines,
  getEstimatedTotal,
  getItemCount,
  getQuantity,
  mergeItems,
  removeItem,
  setQuantity,
} from '../lib/cart.js'
import { useProducts } from '../products/ProductsContext.js'
import { CartContext } from './CartContext.js'

// GitHub Pages sites of the same user share one localStorage, so the keys have a unique prefix.
const STORAGE_KEY = 'bayariq-cart'
const LAST_ORDER_KEY = 'bayariq-last-order'
const EMPTY_CART = { items: [], extraItems: '' }

// The saved cart looks like { items: [{ product, quantity }], extraItems: 'toothpaste' }.
// localStorage throws when the browser blocks storage, and JSON.parse throws on broken data.
// Carts saved by the first version of the site kept their items in another shape: those start empty.
function getSavedCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    const items = Array.isArray(saved?.items)
      ? saved.items.filter((item) => item?.product?.id)
      : []
    return { ...EMPTY_CART, ...saved, items }
  } catch {
    return EMPTY_CART
  }
}

// The last order sent on WhatsApp: { items, extraItems, sentOn: 'YYYY-MM-DD' }, or null.
function getLastOrder() {
  try {
    const saved = JSON.parse(localStorage.getItem(LAST_ORDER_KEY))
    return Array.isArray(saved?.items) && saved.items.length > 0 ? saved : null
  } catch {
    return null
  }
}

function CartProvider({ children }) {
  const { t } = useLanguage()
  const { rawByCategory } = useProducts()
  const { choice } = useBranchChoice()
  const [cart, setCart] = useState(getSavedCart)
  const [lastOrder, setLastOrder] = useState(getLastOrder)
  // Read out by screen readers after each change (see CartAnnouncer.jsx).
  const [announcement, setAnnouncement] = useState('')

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(cart))
    } catch {
      // Storage is blocked: the cart still works, it is just not remembered.
    }
  }, [cart])

  // Every line, flagged when the chosen branch does not sell it, and the lines it can sell.
  const lines = getCartLines(cart.items, rawByCategory, choice?.branchId)
  const availableLines = getAvailableLines(lines)
  // The cartons and packs: the branches do not deliver them (OrderForm.jsx asks to remove them or
  // to pick the order up).
  const pickupOnlyLines = availableLines.filter(
    (line) => line.product.pickupOnly,
  )

  function add(product, amount = 1) {
    setCart((current) => ({
      ...current,
      items: addItem(current.items, product, amount),
    }))
    const quantity = getQuantity(cart.items, product.id) + amount
    setAnnouncement(`${t.cart.added} ${product.name} (${quantity})`)
  }

  function changeQuantity(product, quantity) {
    setCart((current) => ({
      ...current,
      items: setQuantity(current.items, product.id, quantity),
    }))
    setAnnouncement(
      quantity > 0
        ? `${t.cart.quantityChanged} ${product.name} (${quantity})`
        : `${t.cart.removed} ${product.name}`,
    )
  }

  function remove(product) {
    setCart((current) => ({
      ...current,
      items: removeItem(current.items, product.id),
    }))
    setAnnouncement(`${t.cart.removed} ${product.name}`)
  }

  // Takes out every product the chosen branch does not sell.
  function removeUnavailable() {
    const unavailable = new Set(
      lines.filter((line) => !line.isAvailable).map((line) => line.product.id),
    )
    setCart((current) => ({
      ...current,
      items: current.items.filter((item) => !unavailable.has(item.product.id)),
    }))
    setAnnouncement(t.cart.unavailable.removeAll)
  }

  // Takes out the cartons and packs, so the order can be delivered.
  function removePickupOnly() {
    const pickupOnly = new Set(pickupOnlyLines.map((line) => line.product.id))
    setCart((current) => ({
      ...current,
      items: current.items.filter((item) => !pickupOnly.has(item.product.id)),
    }))
    setAnnouncement(t.cart.pickupOnly.removed)
  }

  function setExtraItems(text) {
    setCart((current) => ({ ...current, extraItems: text }))
  }

  function clear() {
    setCart(EMPTY_CART)
    setAnnouncement(t.cart.cleared)
  }

  // Called when an order is sent: it becomes "your last order", so it can be ordered again (it
  // stays in this browser only, like the cart), and the cart starts empty for the next one.
  function finishOrder() {
    // The en-CA way of writing a date is YYYY-MM-DD, in the visitor's own time zone.
    const order = { ...cart, sentOn: new Date().toLocaleDateString('en-CA') }
    setLastOrder(order)
    try {
      localStorage.setItem(LAST_ORDER_KEY, JSON.stringify(order))
    } catch {
      // Storage is blocked: the order just cannot be repeated next time.
    }
    setCart(EMPTY_CART)
  }

  // "Order your last order again": its products join the cart (quantities add up), and its
  // note for unlisted items comes back when the cart has none.
  function reorder() {
    if (!lastOrder) return
    setCart((current) => ({
      items: mergeItems(current.items, lastOrder.items),
      extraItems: current.extraItems.trim()
        ? current.extraItems
        : lastOrder.extraItems,
    }))
    setAnnouncement(t.reorder.added)
  }

  const value = {
    lines,
    availableLines,
    hasUnavailable: availableLines.length < lines.length,
    pickupOnlyLines,
    count: getItemCount(lines),
    // Only what the chosen branch sells counts in the total (prices include 15% VAT).
    total: getEstimatedTotal(availableLines),
    extraItems: cart.extraItems,
    getQuantity: (productId) => getQuantity(cart.items, productId),
    add,
    changeQuantity,
    remove,
    removeUnavailable,
    removePickupOnly,
    setExtraItems,
    clear,
    lastOrder,
    finishOrder,
    reorder,
    announcement,
  }

  return <CartContext value={value}>{children}</CartContext>
}

export default CartProvider
