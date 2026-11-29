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
import TourProvider from './tour/TourProvider.jsx'

// Cards react to a tap on phones, like they do to the mouse (see tapReaction.js).
listenForCardTaps()

// RouterProvider says which page is on screen. ProductsProvider loads the products; the cart,
// the pages and the chat use them. BranchChoiceProvider keeps delivery or pickup and the branch,
// and FavoritesProvider the products marked with the heart.
// CartProvider sits inside LanguageProvider because its messages use the current language.
// ErrorBoundary sits inside LanguageProvider too, so its error message can use the current language.
// TourProvider starts the tour of the site when the visitor asks for help.
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <LanguageProvider>
      <ErrorBoundary>
        <RouterProvider>
          <ProductsProvider>
            <BranchChoiceProvider>
              <CartProvider>
                <FavoritesProvider>
                  <TourProvider>
                    <App />
                  </TourProvider>
                </FavoritesProvider>
              </CartProvider>
            </BranchChoiceProvider>
          </ProductsProvider>
        </RouterProvider>
      </ErrorBoundary>
    </LanguageProvider>
  </StrictMode>,
)
