import { useEffect, useState } from 'react'
import { isFavorite, toggleFavorite } from '../lib/favorites.js'
import { FavoritesContext } from './FavoritesContext.js'

// GitHub Pages sites of the same user share one localStorage, so the key has a unique prefix.
const STORAGE_KEY = 'bayariq-favorites'

// The saved favorites: a list of product copies. Anything else (broken data, blocked storage)
// starts an empty list.
function getSavedFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY))
    return Array.isArray(saved) ? saved.filter((product) => product?.id) : []
  } catch {
    return []
  }
}

// The visitor's favorite products, saved in the browser only (like the cart).
function FavoritesProvider({ children }) {
  const [favorites, setFavorites] = useState(getSavedFavorites)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(favorites))
    } catch {
      // Storage is blocked: the favorites still work, they are just not remembered.
    }
  }, [favorites])

  const value = {
    favorites,
    count: favorites.length,
    isFavorite: (productId) => isFavorite(favorites, productId),
    toggle: (product) =>
      setFavorites((current) => toggleFavorite(current, product)),
  }

  return <FavoritesContext value={value}>{children}</FavoritesContext>
}

export default FavoritesProvider
