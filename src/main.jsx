import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import BranchChoiceProvider from './branch/BranchChoiceProvider.jsx'
import CartProvider from './cart/CartProvider.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { listenForCardTaps } from './components/tapReaction.js'
import FavoritesProvider from './favorites/FavoritesProvider.jsx'
import LanguageProvider from './i18n/LanguageProvider.jsx'
import ProductsProvider from './products/ProductsProvider.jsx'
import RouterProvider from './router/RouterProvider.jsx'
import SettingsProvider from './settings/SettingsProvider.jsx'
import TourProvider from './tour/TourProvider.jsx'

// Cards react to a tap on phones, like they do to the mouse (see tapReaction.js).
listenForCardTaps()

// RouterProvider says which page is on screen. SettingsProvider adds what the panel changed to the
// store's branches (it asks the database in the background). BranchChoiceProvider keeps delivery
// or pickup and the branch; ProductsProvider sits inside it, because the pages only show what that branch sells.
// ProductsProvider loads the products; the cart, the pages and the chat use them.
// FavoritesProvider keeps the products marked with the heart.
// CartProvider sits inside LanguageProvider because its messages use the current language.
// ErrorBoundary sits inside LanguageProvider too, so its error message can use the current language.
// TourProvider starts the tour of the site when the visitor asks for help.
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LanguageProvider>
      <ErrorBoundary>
        <RouterProvider>
          <SettingsProvider>
            <BranchChoiceProvider>
              <ProductsProvider>
                <CartProvider>
                  <FavoritesProvider>
                    <TourProvider>
                      <App />
                    </TourProvider>
                  </FavoritesProvider>
                </CartProvider>
              </ProductsProvider>
            </BranchChoiceProvider>
          </SettingsProvider>
        </RouterProvider>
      </ErrorBoundary>
    </LanguageProvider>
  </StrictMode>,
)
