import { createContext, useContext } from 'react'

export const FavoritesContext = createContext(null)

// Any component can call useFavorites() to read the favorite products and add or remove one.
export function useFavorites() {
  return useContext(FavoritesContext)
}
