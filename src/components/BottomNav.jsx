import { useCart } from '../cart/CartContext.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { fillIn } from '../lib/text.js'
import Link from '../router/Link.jsx'
import { useRouter } from '../router/RouterContext.js'
import {
  CartIcon,
  ChatIcon,
  CloseIcon,
  GridIcon,
  HomeIcon,
  SearchIcon,
} from './Icons.jsx'

// One item of the bar: an icon over a short word, 64px tall for thumbs. The page on screen is
// red (the accent) with a short red bar on top of it; the open chat is green, so red stays for
// the page; the others are grey and light up under a finger or the pointer.
function itemClass(isActive, isOpen = false) {
  let colors =
    'text-muted hover:bg-main-soft hover:text-ink before:bg-transparent'
  if (isActive) colors = 'font-bold text-accent-ink before:bg-accent'
  if (isOpen) colors = 'font-bold bg-main-soft text-main-ink before:bg-main-ink'
  return `group relative flex min-h-16 w-full flex-col items-center justify-center gap-0.5 text-xs transition duration-150 ease-out before:absolute before:inset-x-6 before:top-0 before:h-0.5 before:rounded-full motion-safe:active:scale-95 ${colors}`
}

const ICON =
  'size-6 transition duration-150 ease-out motion-safe:group-hover:-translate-y-0.5'

// The bar at the bottom of the screen on phones (it hides from md up, where the header has room
// for everything): Home, Categories, Search, the chat ("اسأل", which opens the panel of
// ChatBot.jsx above the bar) and the cart with its count. The page leaves room for it (pb-16 in
// App.jsx). The chat's visible word starts its full name ("اسأل مساعد بيارق"), so people who use
// voice control can say what they see.
function BottomNav({ onOpenCategories, isChatOpen, onToggleChat }) {
  const { t } = useLanguage()
  const { route } = useRouter()
  const { count } = useCart()

  // The search bar is in the sticky header, always on screen: this puts the cursor in it,
  // which opens the phone's keyboard.
  function focusSearch() {
    document.getElementById('site-search').focus()
  }

  return (
    <nav
      aria-label={t.bottomNav.label}
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_12px_rgb(0_0_0/0.06)] md:hidden"
    >
      <ul className="grid grid-cols-5">
        <li>
          <Link
            to="#/"
            aria-current={route.name === 'home' ? 'page' : undefined}
            className={itemClass(route.name === 'home')}
          >
            <HomeIcon className={ICON} />
            {t.bottomNav.home}
          </Link>
        </li>
        <li>
          <button
            type="button"
            data-tour="categories"
            onClick={onOpenCategories}
            className={itemClass(route.name === 'category')}
          >
            <GridIcon className={ICON} />
            {t.bottomNav.categories}
          </button>
        </li>
        <li>
          <button
            type="button"
            onClick={focusSearch}
            className={itemClass(route.name === 'search')}
          >
            <SearchIcon className={ICON} />
            {t.bottomNav.search}
          </button>
        </li>
        <li>
          <button
            type="button"
            data-tour="chat"
            onClick={onToggleChat}
            aria-label={t.chat.open}
            aria-expanded={isChatOpen}
            aria-controls="chat-panel"
            aria-haspopup="dialog"
            className={itemClass(false, isChatOpen)}
          >
            {isChatOpen ? (
              <CloseIcon className={ICON} />
            ) : (
              <ChatIcon className={ICON} />
            )}
            {t.bottomNav.chat}
          </button>
        </li>
        <li>
          <Link
            to="#/cart"
            data-tour="cart"
            aria-current={route.name === 'cart' ? 'page' : undefined}
            aria-label={fillIn(t.bottomNav.cartLabel, { count })}
            className={itemClass(route.name === 'cart')}
          >
            <span className="relative">
              <CartIcon className={ICON} />
              {/* A new key makes React draw a new badge, so it pops on every change. */}
              {count > 0 && (
                <span
                  key={count}
                  className="absolute -end-2.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-xs font-bold text-on-accent ring-2 ring-surface motion-safe:animate-pop"
                >
                  {count}
                </span>
              )}
            </span>
            {t.bottomNav.cart}
          </Link>
        </li>
      </ul>
    </nav>
  )
}

export default BottomNav
