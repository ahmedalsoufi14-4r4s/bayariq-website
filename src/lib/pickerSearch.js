// The panel's product search (offers and featured products): one box, suggestions from the
// second letter. It uses the shop's own Arabic-tolerant search (أ إ آ = ا, ة = ه, ى = ي, no
// diacritics, English words like "milk"), and also finds a product by the POS code printed on
// the stock report (the code is the product's id; the data holds no other barcode).
import { filterProducts } from './productSearch.js'

// Two letters are enough to start suggesting.
export const MIN_LETTERS = 2
// A code this long or longer may be typed in part ("10307" finds "1030757"); shorter numbers must
// match a whole code, because a short number would match thousands of codes.
export const MIN_PARTIAL_CODE = 4

const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩'

// "١٠٣٠٧٥٧" -> "1030757": people type with the Arabic keyboard's digits too.
export function toWesternDigits(text) {
  return text.replace(/[٠-٩]/g, (digit) => String(ARABIC_DIGITS.indexOf(digit)))
}

// The products to suggest for what was typed: { products, total }. products is at most `limit`
// of the candidates (the products that may be chosen here), the code matches first and then the
// name matches, each product once; total is how many matched. Nothing before MIN_LETTERS letters.
export function suggestProducts(candidates, query, limit = 8) {
  const typed = toWesternDigits(query).trim()
  if (typed.length < MIN_LETTERS) return { products: [], total: 0 }

  const found = []
  const seen = new Set()
  const add = (product) => {
    if (seen.has(product.id)) return
    seen.add(product.id)
    found.push(product)
  }

  if (/^\d+$/.test(typed)) {
    const hasCode = (product) =>
      product.id === typed || product.posCode === typed
    candidates.filter(hasCode).forEach(add)
    if (typed.length >= MIN_PARTIAL_CODE) {
      candidates
        .filter(
          (product) =>
            product.id.startsWith(typed) || product.posCode?.startsWith(typed),
        )
        .forEach(add)
    }
  }
  filterProducts(candidates, typed).forEach(add)

  return { products: found.slice(0, limit), total: found.length }
}
