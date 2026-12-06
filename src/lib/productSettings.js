// What the staff decided about products in the control panel (Stage E), applied to the product
// files when the site opens. Everything is keyed by the POS code (a product's `id`), so it still
// holds after the product data is replaced. See docs/admin-plan.md.
//   hidden:  { 'kilo-14': ['1030757', …] }  products a branch does not show
//   reviews: { '1030757': { decision, name } }  an owner's answers about prices and names
// `decision` is 'approved', 'hidden' or 'fixed'; `name` is the new name of a 'fixed' one.
import { normalizeText } from './productSearch.js'

const DECISIONS = ['approved', 'hidden', 'fixed']
const NO_SETTINGS = { hidden: {}, reviews: {} }

// The product settings of get_public_settings(), with what is not usable left out. Anything that
// is not what it should be gives no settings at all: the site then hides only the prices that wait
// for a review.
export function productSettingsFromSettings(settings) {
  const hidden = {}
  if (settings?.hidden && typeof settings.hidden === 'object') {
    for (const [branchId, codes] of Object.entries(settings.hidden)) {
      if (Array.isArray(codes)) {
        hidden[branchId] = codes.filter((code) => typeof code === 'string')
      }
    }
  }
  const reviews = {}
  if (settings?.reviews && typeof settings.reviews === 'object') {
    for (const [code, answer] of Object.entries(settings.reviews)) {
      if (DECISIONS.includes(answer?.decision)) {
        reviews[code] = {
          decision: answer.decision,
          name:
            typeof answer.name === 'string' && answer.name !== ''
              ? answer.name
              : null,
        }
      }
    }
  }
  return { hidden, reviews }
}

// Is this product still waiting for an owner's answer? A flagged price is hidden until the answer
// is "approved" or "fixed"; the carton counts are not (the build leaves `hideUntilAnswered` off
// them, they stay on the site while they wait).
export function isWaitingForReview(product, reviews) {
  if (product.review?.hideUntilAnswered !== true) return false
  const decision = reviews[product.id]?.decision
  return decision !== 'approved' && decision !== 'fixed'
}

// Did an owner answer "one piece" to the carton question of this product? The answer is "fixed"
// with the one-piece name ("whole pack" is "approved", or "fixed" with the name that keeps the
// count when the product is shown as one piece while it waits).
function isOnePieceAnswer(product, answer) {
  return (
    product.review?.kind === 'carton_count' &&
    answer?.decision === 'fixed' &&
    answer.name === product.review.onePieceName
  )
}

// The products as the staff left them: a product an owner hid, or whose price still waits for the
// review, is gone; a fixed name replaces the name; a product a branch hides loses that branch's
// price, so that branch does not sell it (and, when every branch hides it, it is gone). "One
// piece" for a carton question also takes away "pickup only" when only the kept count of the pack
// caused it (`pickupFromCount`), never for a real carton. A list nothing changes is returned as
// it is.
export function applyProductSettings(products, settings = NO_SETTINGS) {
  const { hidden, reviews } = settings
  const hiddenIn = Object.entries(hidden).map(([branchId, codes]) => [
    branchId,
    new Set(codes),
  ])
  const result = []
  let isChanged = false
  for (const product of products) {
    const answer = reviews[product.id]
    if (answer?.decision === 'hidden' || isWaitingForReview(product, reviews)) {
      isChanged = true
      continue
    }
    let next = product
    if (isOnePieceAnswer(product, answer) && product.review.pickupFromCount) {
      next = { ...next }
      delete next.pickupOnly
    }
    if (answer?.decision === 'fixed' && answer.name) {
      next = { ...next, name: answer.name }
      // The search reads the normalized name the page made when the files loaded.
      if ('searchText' in product) next.searchText = normalizeText(answer.name)
    }
    const hiding = hiddenIn.filter(
      ([branchId, codes]) =>
        codes.has(product.id) && product.prices[branchId] !== undefined,
    )
    if (hiding.length > 0) {
      const prices = { ...product.prices }
      for (const [branchId] of hiding) delete prices[branchId]
      if (Object.keys(prices).length === 0) {
        isChanged = true
        continue
      }
      next = { ...next, prices }
    }
    if (next !== product) isChanged = true
    result.push(next)
  }
  return isChanged ? result : products
}
