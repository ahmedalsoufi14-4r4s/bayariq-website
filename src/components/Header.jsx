import { useCart } from '../cart/CartContext.js'
import store from '../data/store.json'
import { useFavorites } from '../favorites/FavoritesContext.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { formatPrice } from '../lib/price.js'
import { fillIn } from '../lib/text.js'
import Link from '../router/Link.jsx'
import { CartIcon, GridIcon, HeartIcon, ReceiptIcon } from './Icons.jsx'
import LogoMark from './LogoMark.jsx'
import SearchBox from './SearchBox.jsx'
import { BUTTON_ON_MAIN, ICON_BUTTON } from './styles.js'
import ThemeToggle from './ThemeToggle.jsx'

// The supermarket header, sticky at the top: the logo, the "Categories" button, the big search
// bar, the language and theme buttons, the favorites, and the cart with its count and total.
// On phones the search gets its own row under the logo, and the categories and the cart move to
// the bar at the bottom of the screen (BottomNav.jsx). From md up the header has them itself, and
// from lg up everything fits in one row.
function Header({ onOpenCategories }) {
  const { language, t, toggleLanguage, localize } = useLanguage()
  const { count, total } = useCart()
  const { count: favoriteCount } = useFavorites()
  const otherLanguage = language === 'ar' ? 'en' : 'ar'

  return (
    // z-30 keeps the sticky header above the page. Dialogs still open above it, because
    // showModal() puts them in the browser's top layer.
    <header className="surface-main sticky top-0 z-30 shadow-md shadow-black/10">
      {/* The header keeps the same height while the web font loads: on phones the store name
          always takes a two-line box next to the buttons, and from md up it stays on one line.
          At 360px the name is 15px and the gap 12px (gap-x-3), so "Aswaq Bayariq" and
          "الخير الاقتصادية" fit next to the buttons with room to spare (e2e/brand.spec.js). */}
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2 lg:flex-nowrap lg:gap-x-4 lg:py-3">
        {/* The store's mark on a white plate, so its green leaf shows on the green header.
            basis-0 grow gives it the room left next to the buttons, so they never drop to
            another row. Under the pointer the mark tilts and grows a little (group-hover:). */}
        <Link
          to="#/"
          className="group flex min-w-0 grow basis-0 items-center gap-2 text-[15px] font-bold min-[360px]:h-12 md:text-lg lg:grow-0 lg:basis-auto"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-logo-paper p-0.5 shadow-sm shadow-black/20 transition duration-300 ease-out motion-safe:group-hover:scale-110 motion-safe:group-hover:-rotate-6">
            <LogoMark className="size-full" />
          </span>
          {/* line-clamp-2 shows at most two lines and ends the text with "…" if it needs more.
              min-[360px]: works like md:, but from a width we choose (360px and wider). */}
          <span className="min-[360px]:line-clamp-2 md:line-clamp-1">
            {localize(store, 'name')}
          </span>
        </Link>

        {/* Opens every category (CategoriesMenu.jsx). On phones the bottom bar has this button.
            The wrapper hides it: a display class on the button itself (inline-flex) could win
            over "hidden". */}
        <div className="hidden md:block">
          <button
            type="button"
            data-tour="categories"
            onClick={onOpenCategories}
            className={`${BUTTON_ON_MAIN} group min-h-11 px-4 text-sm font-bold`}
          >
            <GridIcon className="size-5 motion-safe:group-hover:animate-wiggle" />
            {t.categories.button}
          </button>
        </div>

        <SearchBox className="order-last w-full lg:order-none lg:w-auto lg:flex-1" />

        <div className="flex items-center gap-1">
          <button
            type="button"
            lang={otherLanguage}
            onClick={toggleLanguage}
            className={`${BUTTON_ON_MAIN} me-1 min-h-11 px-3 text-sm`}
          >
            {t.switchLanguage}
          </button>

          <ThemeToggle />

          {/* "طلباتي", the orders sent from this device. On phones it is in the categories
              panel (the menu), so the store's name keeps its room at 360px. */}
          <div className="hidden md:block">
            <Link
              to="#/orders"
              aria-label={t.myOrders.title}
              title={t.myOrders.title}
              className={`${ICON_BUTTON} hover:bg-main-hover`}
            >
              <ReceiptIcon className="size-6 transition duration-150 ease-out motion-safe:group-hover:-rotate-6" />
            </Link>
          </div>

          {/* The favorites, with how many there are on a white badge (red stays for the cart).
              The heart grows a little under the pointer. */}
          <Link
            to="#/favorites"
            data-tour="favorites"
            aria-label={fillIn(t.header.favoritesLabel, {
              count: favoriteCount,
            })}
            className={`${ICON_BUTTON} relative hover:bg-main-hover`}
          >
            <HeartIcon className="size-6 transition duration-150 ease-out motion-safe:group-hover:scale-110" />
            {favoriteCount > 0 && (
              <span
                key={favoriteCount}
                className="absolute -end-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-on-main px-1 text-xs font-bold text-main-ink motion-safe:animate-pop"
              >
                {favoriteCount}
              </span>
            )}
          </Link>

          {/* The cart with its count and, once something is in it, its total. The cart icon
              rocks when the pointer comes over it. On phones it is in the bottom bar. */}
          <div className="hidden md:block">
            <Link
              to="#/cart"
              data-tour="cart"
              aria-label={fillIn(t.header.cartLabel, {
                count,
                total: formatPrice(total, t.currency),
              })}
              className={`${ICON_BUTTON} relative w-auto gap-2 px-3 hover:bg-main-hover`}
            >
              <span className="relative">
                <CartIcon className="size-6 motion-safe:group-hover:animate-wiggle" />
                {/* A new key makes React draw a new badge, so the pop animation plays on every
                  change. The white ring sets the red badge apart from the green header. */}
                {count > 0 && (
                  <span
                    key={count}
                    className="absolute -end-2.5 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-xs font-bold text-on-accent ring-2 ring-on-main motion-safe:animate-pop"
                  >
                    {count}
                  </span>
                )}
              </span>
              <span
                key={total}
                className="text-sm font-bold motion-safe:animate-roll"
              >
                {count > 0 ? formatPrice(total, t.currency) : t.header.cart}
              </span>
            </Link>
          </div>
        </div>
      </div>
    </header>
  )
}

export default Header
