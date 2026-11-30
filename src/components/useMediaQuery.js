import { useSyncExternalStore } from 'react'

// Whether the screen matches a CSS media query, like '(min-width: 640px)', kept up to date when
// the window is resized or the phone is turned. Like the router (src/router/), it uses
// useSyncExternalStore: React asks the browser during the render itself, so even the first render
// is right and nothing flashes.
export function useMediaQuery(query) {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query)
      list.addEventListener('change', onChange)
      return () => list.removeEventListener('change', onChange)
    },
    () => window.matchMedia(query).matches,
  )
}
