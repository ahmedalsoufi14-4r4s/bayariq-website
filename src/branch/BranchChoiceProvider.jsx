import { useMemo, useState } from 'react'
import BranchChooser from '../components/BranchChooser.jsx'
import { useCustomerLocation } from '../components/useCustomerLocation.js'
import staticStore from '../data/store.json'
import { readChoice } from '../lib/branchChoice.js'
import { useStore } from '../settings/SettingsContext.js'
import { BranchChoiceContext } from './BranchChoiceContext.js'

// GitHub Pages sites of the same user share one localStorage, so the key has a unique prefix.
// playwright.config.js saves the same key, so the browser tests start with a branch chosen.
const STORAGE_KEY = 'bayariq-branch-choice'

// The choice saved in the browser as it was written (or null), not yet checked against the
// branches: whether it still fits is decided in the provider, with the settings the panel saved.
function getSavedChoice() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY))
  } catch {
    return null
  }
}

// Delivery or pickup, and which branch. On the first visit the chooser opens by itself; the
// header shows the choice and opens the chooser again, and the cart sends the order to that
// branch. The customer's location (only when they share it) lives here too, so the chooser and
// the cart use the same one. It is never saved.
function BranchChoiceProvider({ children }) {
  const store = useStore()
  const [savedChoice, setSavedChoice] = useState(getSavedChoice)
  // A choice is only used while it still fits the store: a branch that stops delivering (the panel
  // switched it off) no longer fits a saved "delivery from there", and the visitor chooses again.
  const choice = useMemo(
    () => readChoice(savedChoice, store.branches),
    [savedChoice, store.branches],
  )
  const [isChooserOpen, setIsChooserOpen] = useState(
    () => readChoice(getSavedChoice(), staticStore.branches) === null,
  )
  const customerLocation = useCustomerLocation()

  function saveChoice(next) {
    setSavedChoice(next)
    setIsChooserOpen(false)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      // Storage is blocked: the choice still works on this visit.
    }
  }

  const value = {
    choice,
    branch: store.branches.find((item) => item.id === choice?.branchId) ?? null,
    saveChoice,
    isChooserOpen,
    openChooser: () => setIsChooserOpen(true),
    closeChooser: () => setIsChooserOpen(false),
    customerLocation,
  }

  return (
    <BranchChoiceContext value={value}>
      {children}
      {isChooserOpen && <BranchChooser />}
    </BranchChoiceContext>
  )
}

export default BranchChoiceProvider
