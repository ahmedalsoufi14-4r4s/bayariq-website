import { createContext, useContext } from 'react'

export const TourContext = createContext(null)

// Any component can call useTour() to start the tour of the site,
// or to know whether it is running (isRunning).
export function useTour() {
  return useContext(TourContext)
}
