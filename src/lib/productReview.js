// The panel's Products screen (Stage E): the price review queue and what an answer saves. The
// products flagged by the build carry `review` (scripts/sources/stock-report/build.js):
//   { kind: 'price', reason: 'sameName' | 'branchGap' | 'veryHigh' }       the price looks wrong
//   { kind: 'carton_count', important, onePieceName }                      one piece or a pack?
// A carton count whose price leans to one piece is shown as one piece while it waits
// (`shownAs: 'onePiece'`, with `wholePackName`, the name that keeps the count).
// An owner's answer is a row of product_reviews, keyed by the POS code (the product's id), so it
// still counts after the product data is replaced. This data is temporary (a stand-in until the
// DataSpace API), so the queue stays simple.
import { isWaitingForReview } from './productSettings.js'

export const REVIEW_NAME_MAX = 200

// The products still waiting for an answer, in the order they are asked: the important ones first
// (a price that looks wrong, which keeps the product off the site, then a carton count whose price
// may mislead), then the ones that can wait. Each is { product, group, question } where group is
// 'important' or 'optional' and question 'price' or 'cartonCount'.
export function reviewQueue(products, reviews) {
  const waiting = []
  for (const product of products) {
    if (!product.review || reviews[product.id]) continue
    const isPrice = product.review.kind === 'price'
    waiting.push({
      product,
      group: isPrice || product.review.important ? 'important' : 'optional',
      question: isPrice ? 'price' : 'cartonCount',
    })
  }
  const rank = (entry) =>
    entry.group === 'optional' ? 2 : entry.question === 'price' ? 0 : 1
  return waiting.sort(
    (a, b) =>
      rank(a) - rank(b) || a.product.name.localeCompare(b.product.name, 'ar'),
  )
}

// What the owner may answer for a question: 'correct', 'hide', 'rename' for a price, and
// 'onePiece', 'wholePack', 'hide' for a carton count.
export const ANSWERS = {
  price: ['correct', 'hide', 'rename'],
  cartonCount: ['onePiece', 'wholePack', 'hide'],
}

// The answer to save (what saveReview takes), or null when it cannot be made: a new name must be
// 1 to 200 characters. "One piece" gives the name without the pack's count; "whole pack" keeps the
// name, or puts the count back when the product is shown as one piece while it waits.
export function buildAnswer(product, choice, newName = '') {
  const { kind, onePieceName, wholePackName } = product.review
  const base = { code: product.id, kind }
  if (choice === 'hide') return { ...base, decision: 'hidden' }
  if (kind === 'price' && choice === 'correct') {
    return { ...base, decision: 'approved' }
  }
  if (kind === 'price' && choice === 'rename') {
    const name = newName.trim()
    if (name === '' || name.length > REVIEW_NAME_MAX) return null
    return { ...base, decision: 'fixed', name }
  }
  if (kind === 'carton_count' && choice === 'onePiece') {
    return {
      ...base,
      decision: 'fixed',
      name: onePieceName,
      carton: 'onePiece',
    }
  }
  if (kind === 'carton_count' && choice === 'wholePack') {
    return wholePackName
      ? { ...base, decision: 'fixed', name: wholePackName, carton: 'wholePack' }
      : { ...base, decision: 'approved', carton: 'wholePack' }
  }
  return null
}

// How many answers the owners still owe, for the small counter on the Products tab.
export function countWaiting(products, reviews) {
  return reviewQueue(products, reviews).length
}

// The products hidden in the branches, for the "hidden" list: [{ code, branchId }] for the given
// branches only, sorted by branch then code. hidden is { 'kilo-14': ['code', …] }.
export function hiddenEntries(hidden, branchIds) {
  return branchIds
    .flatMap((branchId) =>
      (hidden[branchId] ?? []).map((code) => ({ code, branchId })),
    )
    .sort(
      (a, b) =>
        branchIds.indexOf(a.branchId) - branchIds.indexOf(b.branchId) ||
        (a.code < b.code ? -1 : a.code > b.code ? 1 : 0),
    )
}

// Is this product shown to customers of the branch right now (not hidden there)?
export function isShownIn(hidden, branchId, code) {
  return !(hidden[branchId] ?? []).includes(code)
}

// Changes the panel's copy of the settings after a save, without asking the database again.
export function withHidden(hidden, branchId, code, isHidden) {
  const others = (hidden[branchId] ?? []).filter((item) => item !== code)
  return { ...hidden, [branchId]: isHidden ? [...others, code] : others }
}

export function withReview(reviews, code, review) {
  const next = { ...reviews }
  if (review) next[code] = review
  else delete next[code]
  return next
}

// A product the staff left on the site in this branch: the panel's product search offers these
// for hiding (a product the branch does not sell is not shown). isWaitingForReview comes from the
// shop's rules, so both agree.
export function isOnSite(product, reviews) {
  return (
    !isWaitingForReview(product, reviews) &&
    reviews[product.id]?.decision !== 'hidden'
  )
}
