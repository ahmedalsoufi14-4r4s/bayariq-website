import { createContext, useContext } from 'react'
import { useBranchChoice } from '../branch/BranchChoiceContext.js'
import staticOffers from '../data/offers.json'
import store from '../data/store.json'
import { getActiveOffers, getOffersForBranch } from '../lib/offers.js'
import { getDeliveryRules } from '../lib/storeSettings.js'

export const SettingsContext = createContext(null)

const NO_PRODUCT_SETTINGS = { hidden: {}, reviews: {} }

// The store as the pages use it: store.json with what the panel changed on top of it (see
// SettingsProvider.jsx and src/lib/storeSettings.js). Outside the provider (a test of one
// component, say) it is store.json as it is.
export function useStore() {
  return useContext(SettingsContext)?.store ?? store
}

// Asks the database for the settings again, for when an order was refused because the page's
// copy had gone out of date (the minimum was raised, delivery was switched off…).
export function useRefreshSettings() {
  return useContext(SettingsContext)?.refresh ?? (() => {})
}

// 'loading' until the database has answered once, then 'ready', or 'failed' when it never did
// (the pages then use their static files).
export function useSettingsStatus() {
  return useContext(SettingsContext)?.status ?? 'failed'
}

// Every offer the site knows: the panel's when the database answered, offers.json otherwise. Not
// yet filtered for the branch or the day: see useVisibleOffers.
export function useOffers() {
  return useContext(SettingsContext)?.offers ?? staticOffers
}

// The offers the visitor sees now: running today, and for the chosen branch (or for every branch).
export function useVisibleOffers() {
  const offers = useOffers()
  const { choice } = useBranchChoice()
  return getOffersForBranch(
    getActiveOffers(offers, new Date()),
    choice?.branchId ?? null,
  )
}

// The featured lists staff chose, { 'al-mahamid': [{ id, category }] }: a branch with no choice
// is not in it, and shows the default list (see src/lib/featured.js).
export function usePublicFeatured() {
  return useContext(SettingsContext)?.featured ?? {}
}

// What the staff decided about products, { hidden, reviews } (see src/lib/productSettings.js):
// before the database answers (or without it) nothing is decided, so only the prices that wait
// for a review are hidden.
export function useProductSettings() {
  return useContext(SettingsContext)?.productSettings ?? NO_PRODUCT_SETTINGS
}

// The delivery rules for the visitor's chosen branch, or the store's general ones when no branch
// is chosen or the chosen one does not deliver.
export function useDelivery() {
  const store = useStore()
  const { branch } = useBranchChoice()
  return getDeliveryRules(store, branch)
}
