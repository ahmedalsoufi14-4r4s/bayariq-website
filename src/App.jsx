import { useEffect, useState } from 'react'
import CartAnnouncer from './cart/CartAnnouncer.jsx'
import BottomNav from './components/BottomNav.jsx'
import BranchBar from './components/BranchBar.jsx'
import CategoriesMenu from './components/CategoriesMenu.jsx'
import ChatBot from './components/ChatBot.jsx'
import Footer from './components/Footer.jsx'
import Header from './components/Header.jsx'
import TopStrip from './components/TopStrip.jsx'
import BranchesPage from './pages/BranchesPage.jsx'
import CartPage from './pages/CartPage.jsx'
import CategoryPage from './pages/CategoryPage.jsx'
import FavoritesPage from './pages/FavoritesPage.jsx'
import HomePage from './pages/HomePage.jsx'
import InfoPage from './pages/InfoPage.jsx'
import OfferPage from './pages/OfferPage.jsx'
import NotFoundPage from './pages/NotFoundPage.jsx'
import ProductPage from './pages/ProductPage.jsx'
import SearchPage from './pages/SearchPage.jsx'
import MyOrdersPage from './pages/MyOrdersPage.jsx'
import TrackPage from './pages/TrackPage.jsx'
import { useRouter } from './router/RouterContext.js'

// The page component of each route name in src/lib/routes.js.
const PAGES = {
  home: HomePage,
  category: CategoryPage,
  search: SearchPage,
  product: ProductPage,
  cart: CartPage,
  favorites: FavoritesPage,
  offer: OfferPage,
  branches: BranchesPage,
  delivery: InfoPage,
  returns: InfoPage,
  privacy: InfoPage,
  contact: InfoPage,
  track: TrackPage,
  myOrders: MyOrdersPage,
  notFound: NotFoundPage,
}

// The frame around every page: the delivery strip, the sticky header, the branch bar, the
// page itself, the footer, the phone's bottom bar and the chat. Whether the chat is open lives
// here, because two buttons open it: the round one from md up (ChatBot.jsx) and the one in the
// phone's bottom bar (BottomNav.jsx).
// The page gets a new key for each address, so it starts fresh (scrolled up, its own state).
// pb-16 leaves room for the bottom bar on phones (BottomNav.jsx).
function App() {
  const { route } = useRouter()
  const [isCategoriesOpen, setIsCategoriesOpen] = useState(false)
  const [isChatOpen, setIsChatOpen] = useState(false)
  const Page = PAGES[route.name]

  // Pauses the moving background (the hero and the waves) while the tab is in the background,
  // so it uses no battery there: index.css stops every animation under data-tab-hidden.
  useEffect(() => {
    function updateTabState() {
      document.documentElement.toggleAttribute(
        'data-tab-hidden',
        document.hidden,
      )
    }
    document.addEventListener('visibilitychange', updateTabState)
    return () =>
      document.removeEventListener('visibilitychange', updateTabState)
  }, [])

  return (
    <div className="flex min-h-dvh flex-col pb-16 md:pb-0">
      <TopStrip />
      <Header onOpenCategories={() => setIsCategoriesOpen(true)} />
      <BranchBar />
      {/* tabIndex -1 lets the skip link move focus here (Header.jsx). */}
      <main id="main" tabIndex={-1} className="flex-1 outline-none">
        <Page key={route.path} route={route} />
      </main>
      <Footer onOpenCategories={() => setIsCategoriesOpen(true)} />
      <BottomNav
        onOpenCategories={() => setIsCategoriesOpen(true)}
        isChatOpen={isChatOpen}
        onToggleChat={() => setIsChatOpen(!isChatOpen)}
      />
      <ChatBot isOpen={isChatOpen} onOpenChange={setIsChatOpen} />
      <CategoriesMenu
        isOpen={isCategoriesOpen}
        onClose={() => setIsCategoriesOpen(false)}
      />
      <CartAnnouncer />
    </div>
  )
}

export default App
