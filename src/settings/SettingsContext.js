import { createContext, useContext } from 'react'
import store from '../data/store.json'
import { getDeliveryRules } from '../lib/storeSettings.js'
import { useBranchChoice } from '../branch/BranchChoiceContext.js'

export const SettingsContext = createContext(null)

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

// The delivery rules for the visitor's chosen branch, or the store's general ones when no branch
// is chosen or the chosen one does not deliver.
export function useDelivery() {
  const store = useStore()
  const { branch } = useBranchChoice()
  return getDeliveryRules(store, branch)
}
