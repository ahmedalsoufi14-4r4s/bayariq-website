// 5 -> "5 ر.س" and 4.5 -> "4.50 ر.س". The currency label comes from the language file.
export function formatPrice(price, currency) {
  const amount = Number.isInteger(price) ? String(price) : price.toFixed(2)
  return `${amount} ${currency}`
}

// The price of a product as the cards and pages show it, with t the texts of ar.json or en.json:
// "16.50 ر.س", "25 ر.س للكيلو" for a product sold by the kilo, "من 16.50 ر.س" while no branch is
// chosen and the branches charge different prices, or "السعر عند الطلب" without a price.
export function formatProductPrice(product, t) {
  if (product.price === null || product.price === undefined) {
    return t.products.priceOnRequest
  }
  let text = formatPrice(product.price, t.currency)
  if (product.unit === 'kg') text = `${text} ${t.products.perKg}`
  return product.priceVaries
    ? t.products.priceFrom.replace('{price}', text)
    : text
}
