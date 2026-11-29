import { useCallback, useRef, useState } from 'react'
import TourGuide from '../components/TourGuide.jsx'
import tourSteps from '../data/tour.json'
import { findTarget } from './findTarget.js'
import { TourContext } from './TourContext.js'

// The tour of the site. It never starts by itself: the "Help" buttons in the branch bar and
// the footer start it (startTour from useTour()).
function TourProvider({ children }) {
  // How many tours have started. Each one gets a fresh TourGuide (its key), from step one.
  const [run, setRun] = useState(0)
  const [isRunning, setIsRunning] = useState(false)
  const [steps, setSteps] = useState([])
  // Where focus and the page were before the tour, to go back there afterwards.
  const before = useRef(null)

  // returnFocusTo is the element that gets focus back when the tour ends, like the Help
  // button that started it. useCallback keeps the same function on every render.
  const startTour = useCallback((returnFocusTo) => {
    // Only the steps whose element is on the page: "Add to cart" needs a product card.
    const available = tourSteps.filter((step) => findTarget(step.target))
    if (available.length === 0) return
    before.current = { element: returnFocusTo, scrollY: window.scrollY }
    setSteps(available)
    setIsRunning(true)
    setRun((current) => current + 1)
  }, [])

  // After the tour the page scrolls back to where the visitor was, and focus goes back.
  function endTour() {
    setIsRunning(false)
    const { element, scrollY } = before.current
    window.scrollTo({ top: scrollY })
    element?.focus({ preventScroll: true })
  }

  return (
    <TourContext value={{ startTour, isRunning }}>
      {children}
      {run > 0 && <TourGuide key={run} steps={steps} onEnd={endTour} />}
    </TourContext>
  )
}

export default TourProvider
