// Order numbers: the branch's short code and a running number, like "MH-1024" (Al Mahamid) or
// "K14-1025" (Kilo 14). The database gives them out (place_order); the codes are "orderCode" in
// store.json and order_code in the branches table. Easy to read out on the phone.

export function formatOrderNumber(orderCode, sequence) {
  return `${orderCode}-${sequence}`
}

export function isOrderNumber(text) {
  return /^[A-Z0-9]{1,4}-\d{4,}$/.test(text)
}
