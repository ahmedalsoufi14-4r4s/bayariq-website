import {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react'
import { matchRoute, parseHash } from '../lib/routes.js'
import { RouterContext } from './RouterContext.js'

// The router's own event. pushState and replaceState change the address without telling
// anyone, so navigate() sends this event to say that it changed.
const NAVIGATE_EVENT = 'bayariq-navigate'

// Calls onChange whenever the address changes: the back and forward buttons ("popstate") and
// navigate(). Gives back the function that stops listening.
function subscribe(onChange) {
  window.addEventListener('popstate', onChange)
  window.addEventListener(NAVIGATE_EVENT, onChange)
  return () => {
    window.removeEventListener('popstate', onChange)
    window.removeEventListener(NAVIGATE_EVENT, onChange)
  }
}

function getHash() {
  return window.location.hash
}

// The router puts the page back where it was itself, so the browser should not try.
history.scrollRestoration = 'manual'

// A tiny router for the hash addresses of src/lib/routes.js, so the site needs no extra library.
// Each step of the browser history remembers how far down its page was scrolled
// (history.state.scrollY), so the back button returns to the same place in a long list.
function RouterProvider({ children }) {
  // useSyncExternalStore is React's way to read a value that lives outside React (here the
  // address) and to draw again whenever it changes. It checks the value again right after it
  // starts listening, so a change that happens while the page starts is never missed.
  const hash = useSyncExternalStore(subscribe, getHash)
  const route = useMemo(() => {
    const { path, query } = parseHash(hash)
    return { path, query, ...matchRoute(path) }
  }, [hash])
  // The address the page was last drawn for, and whether the next change only replaced the
  // address (filters, sorting): then the page stays where it is. Refs, because they only
  // matter to the effect below and never have to draw anything.
  const shownHash = useRef(hash)
  const isReplacing = useRef(false)

  // Goes to another address, like '#/cart'. With replace, the address changes without a new
  // step in the history, and the page stays where it is.
  // useCallback keeps the same function on every render, so effects that use it run only once.
  const navigate = useCallback((to, { replace = false } = {}) => {
    if (to === window.location.hash) {
      // The page on screen again (like Home on the home page): back to its top.
      if (!replace) window.scrollTo({ top: 0 })
      return
    }
    if (replace) {
      history.replaceState(history.state, '', to)
      isReplacing.current = true
    } else {
      // The page we leave remembers how far down it was, for the back button.
      history.replaceState({ ...history.state, scrollY: window.scrollY }, '')
      history.pushState({ scrollY: 0 }, '', to)
    }
    window.dispatchEvent(new Event(NAVIGATE_EVENT))
  }, [])

  // Runs after the page is drawn for a new address, before the browser paints it: a new page
  // starts at its top (scrollY 0), and back or forward goes to where that page was.
  useLayoutEffect(() => {
    if (shownHash.current === hash) return
    shownHash.current = hash
    if (isReplacing.current) {
      isReplacing.current = false
      return
    }
    window.scrollTo({ top: history.state?.scrollY ?? 0, behavior: 'instant' })
    // Screen readers start reading the new page at its title (each page's h1 has tabIndex -1).
    // preventScroll keeps the place chosen above.
    document.querySelector('main h1')?.focus({ preventScroll: true })
  }, [hash])

  return <RouterContext value={{ route, navigate }}>{children}</RouterContext>
}

export default RouterProvider
