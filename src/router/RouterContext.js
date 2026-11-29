import { createContext, useContext } from 'react'

export const RouterContext = createContext(null)

// Any component can call useRouter() to read the page on screen (route) and to go to another
// page (navigate). route is { name, params, path, query }, see src/lib/routes.js.
export function useRouter() {
  return useContext(RouterContext)
}
