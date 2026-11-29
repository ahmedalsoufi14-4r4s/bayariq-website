import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { matchRoute, parseHash } from '../lib/routes.js'
import { RouterContext } from './RouterContext.js'

// The page of the address in the browser's address bar.
function readRoute() {
  const { path, query } = parseHash(window.location.hash)
  return { path, query, ...matchRoute(path) }
}

// A tiny router for the hash addresses of src/lib/routes.js, so the site needs no extra library.
// It keeps the page on screen in state, and changes it when a link is followed (navigate) or
// when the visitor uses the browser's back and forward buttons ("popstate").
// The browser history remembers how far down each page was scrolled (history.state), so the
// back button returns to the same place in a long product list.
function RouterProvider({ children }) {
  // scrollY: where the new page starts (null: stay where it is). isNewPage: move the screen
  // reader's focus to the new page's title.
  const [location, setLocation] = useState(() => ({
    route: readRoute(),
    scrollY: null,
    isNewPage: false,
  }))

  useEffect(() => {
    // The router puts the page back where it was itself, so the browser should not try.
    history.scrollRestoration = 'manual'
    function handlePopState() {
      setLocation({
        route: readRoute(),
        scrollY: history.state?.scrollY ?? 0,
        isNewPage: true,
      })
    }
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  // Goes to another address, like '#/cart'. With replace, the address changes without a new
  // step in the history (for filters and sorting), and the page stays where it is.
  // useCallback keeps the same function on every render, so effects that use it run only once.
  const navigate = useCallback((hash, { replace = false } = {}) => {
    if (replace) {
      history.replaceState(history.state, '', hash)
      setLocation({ route: readRoute(), scrollY: null, isNewPage: false })
      return
    }
    // The page we leave remembers how far down it was, for the back button.
    history.replaceState({ ...history.state, scrollY: window.scrollY }, '')
    history.pushState({ scrollY: 0 }, '', hash)
    setLocation({ route: readRoute(), scrollY: 0, isNewPage: true })
  }, [])

  // Runs after the new page is drawn, before the browser paints it.
  useLayoutEffect(() => {
    const { scrollY, isNewPage } = location
    if (scrollY !== null) window.scrollTo({ top: scrollY, behavior: 'instant' })
    // Screen readers start reading the new page at its title (each page's h1 has tabIndex -1).
    // preventScroll keeps the place chosen above.
    if (isNewPage) {
      document.querySelector('main h1')?.focus({ preventScroll: true })
    }
  }, [location])

  return (
    <RouterContext value={{ route: location.route, navigate }}>
      {children}
    </RouterContext>
  )
}

export default RouterProvider
