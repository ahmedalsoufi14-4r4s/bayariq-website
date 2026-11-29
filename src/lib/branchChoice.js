import { findNearestDeliveringBranch, getDistanceKm } from './delivery.js'

// The visitor's choice of how to get the order and from which branch:
// { method: 'delivery' or 'pickup', branchId: 'al-mahamid' }. It is saved in the browser, shown
// in the header and used by the cart (BranchChoiceProvider.jsx).

export const METHODS = ['delivery', 'pickup']

// The branches that can be chosen for a method: every branch for pickup, and only the branches
// that deliver ("delivers": true in store.json) for delivery.
export function getBranchesFor(method, branches) {
  return method === 'delivery'
    ? branches.filter((branch) => branch.delivers === true)
    : branches
}

// A saved choice is only used while it still fits the store: a known method and an active branch
// that offers it. An old or broken value, or a branch that was hidden since, gives null, and the
// visitor chooses again.
export function readChoice(saved, branches) {
  if (!saved || !METHODS.includes(saved.method)) return null
  const fits = getBranchesFor(saved.method, branches).some(
    (branch) => branch.id === saved.branchId,
  )
  return fits ? { method: saved.method, branchId: saved.branchId } : null
}

// The branches with their straight-line distance from a place, nearest first.
export function sortByDistance(place, branches) {
  return branches
    .map((branch) => ({ branch, distanceKm: getDistanceKm(place, branch) }))
    .sort((a, b) => a.distanceKm - b.distanceKm)
}

// The branch to suggest once the visitor shares their location: for delivery the nearest branch
// that delivers that far (or null when none does), for pickup simply the nearest branch.
export function suggestBranch({ method, place, branches, delivery }) {
  if (method === 'delivery') {
    return findNearestDeliveringBranch(place, branches, delivery)
  }
  return sortByDistance(place, branches)[0]?.branch ?? null
}
