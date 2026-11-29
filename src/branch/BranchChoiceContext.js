import { createContext, useContext } from 'react'

export const BranchChoiceContext = createContext(null)

// Any component can call useBranchChoice() to read the visitor's delivery or pickup choice and
// branch, change them, or open the branch chooser (see BranchChoiceProvider.jsx).
export function useBranchChoice() {
  return useContext(BranchChoiceContext)
}
