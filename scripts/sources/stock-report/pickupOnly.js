// Cartons and packs are pickup only: the branches cannot deliver them (water, Indomie, anything
// sold by the carton), but customers who pick up at the branch can still buy them.
// Pure functions: pickupOnly.test.js tests them.
//
// A product is pickup only when:
// 1. its POS unit is كرتون, شدة or بالة (the unit keys carton, pack and bale), or
// 2. its name has the word كرتون, كرتونة or كرتونه ("كرتوني", packed in a carton, does not count),
//    or
// 3. its name keeps a carton count of 12 or more because its price is for the whole carton
//    (wholeCarton, set by build-products.js from the price check in cartonCounts.js).
// data/pickup-only.json corrects these rules by POS code, and wins over them.
//
// A leading count of 12 or more does not count by itself: on the branch data of 29 Nov such
// names are nearly always priced per piece ("بيبسي علب 24 * 320 مل" at 2.50, one can).
import { cleanName } from './branchItems.js'

const PICKUP_UNITS = new Set(['carton', 'pack', 'bale'])

// The word on its own: no letter right before or after it.
const CARTON_WORD = /(?<!\p{L})(كرتون|كرتونة|كرتونه)(?!\p{L})/u

export function hasCartonWord(name) {
  return CARTON_WORD.test(cleanName(name))
}

// product is { id, posCode?, posName, unit, wholeCarton? } (posCode only when the POS reuses a
// code, see build-products.js). overrides is data/pickup-only.json: { add: [posCodes],
// remove: [posCodes] }.
export function isPickupOnly(product, overrides) {
  const posCode = product.posCode ?? product.id
  if (overrides.remove.includes(posCode)) return false
  if (overrides.add.includes(posCode)) return true
  return (
    PICKUP_UNITS.has(product.unit) ||
    hasCartonWord(product.posName) ||
    Boolean(product.wholeCarton)
  )
}
