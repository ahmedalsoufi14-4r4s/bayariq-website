import { useState } from 'react'
import BranchChooser from '../components/BranchChooser.jsx'
import { useCustomerLocation } from '../components/useCustomerLocation.js'
import store from '../data/store.json'
import { readChoice } from '../lib/branchChoice.js'
import { BranchChoiceContext } from './BranchChoiceContext.js'

// GitHub Pages sites of the same user share one localStorage, so the key has a unique prefix.
// playwright.config.js saves the same key, so the browser tests start with a branch chosen.
const STORAGE_KEY = 'bayariq-branch-choice'

// The saved choice, or null on the first visit (or when it no longer fits, see readChoice).
function getSavedChoice() {
  try {
    return readChoice(
      JSON.parse(localStorage.getItem(STORAGE_KEY)),
      store.branches,
    )
  } catch {
    return null
  }
}

// Delivery or pickup, and which branch. On the first visit the chooser opens by itself; the
// header shows the choice and opens the chooser again, and the cart sends the order to that
// branch. The customer's location (only when they share it) lives here too, so the chooser and
// the cart use the same one. It is never saved.
function BranchChoiceProvider({ children }) {
  const [choice, setChoice] = useState(getSavedChoice)
  const [isChooserOpen, setIsChooserOpen] = useState(
    () => getSavedChoice() === null,
  )
  const customerLocation = useCustomerLocation()

  function saveChoice(next) {
    setChoice(next)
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
