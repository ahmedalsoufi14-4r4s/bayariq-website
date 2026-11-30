import { useCart } from '../cart/CartContext.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { getSize } from '../lib/catalog.js'
import { formatProductPrice } from '../lib/price.js'
import { productHash } from '../lib/routes.js'
import Link from '../router/Link.jsx'
import FavoriteButton from './FavoriteButton.jsx'
import { PlusIcon } from './Icons.jsx'
import PickupOnlyBadge from './PickupOnlyBadge.jsx'
import ProductImage from './ProductImage.jsx'
import ProductName from './ProductName.jsx'
import QuantityStepper from './QuantityStepper.jsx'
import { CARD } from './styles.js'

// A clean white product card: the picture with a heart for the favorites, the name, the size
// printed in the name (or the unit), the price, and a small round green "+" that adds the
// product. Once it is in the cart, the "+" becomes "− 2 +". Red stays for the few key actions of
// the site (10%), so the cards use the green.
// The name is a link that covers the whole card (after:absolute after:inset-0), so a tap anywhere
// opens the product page; the buttons sit above it (relative z-10).
// eager: the card is on screen when the page opens, so its photo loads right away.
// Cartons and packs have "استلام من الفرع فقط" over the bottom of their picture, so the card
// keeps its height (the loading boxes in HomePage.jsx are exactly as tall).
function ProductCard({ product, eager = false }) {
  const { t } = useLanguage()
  const { add, changeQuantity, getQuantity } = useCart()
  const quantity = getQuantity(product.id)

  return (
    // isolate keeps the z-10 below inside this card, so its buttons never cover the sticky header.
    // group lets the picture zoom while the pointer is anywhere on the card (ProductImage.jsx).
    <article className={`group isolate flex h-full flex-col ${CARD}`}>
      <div className="relative overflow-hidden rounded-t-2xl">
        <ProductImage product={product} eager={eager} />
        {product.pickupOnly && (
          <PickupOnlyBadge className="absolute start-2 bottom-2" />
        )}
      </div>
      <FavoriteButton
        product={product}
        className="absolute end-1 top-1 z-10 bg-surface/90 shadow-sm hover:bg-surface"
      />

      <div className="flex flex-1 flex-col gap-1 p-3">
        {/* min-h keeps two lines for the name, so the prices line up across a row. */}
        <h3 className="line-clamp-2 min-h-[2lh] text-sm font-bold">
          <Link
            to={productHash(product)}
            className="after:absolute after:inset-0 after:rounded-2xl"
          >
            <ProductName product={product} />
          </Link>
        </h3>
        <p className="text-sm text-muted">
          {getSize(product.name) ?? t.products.units[product.unit]}
        </p>
        <p className="mt-auto pt-1 font-bold text-main-ink">
          {formatProductPrice(product, t)}
        </p>
        {/* The row keeps its 44px height, so the card does not grow when the stepper shows.
            group/add is a named group: the plus turns only when the button itself is hovered. */}
        <div className="relative z-10 mt-1 flex h-11 justify-end">
          {quantity === 0 ? (
            <button
              type="button"
              data-tour="add"
              onClick={() => add(product)}
              aria-label={`${t.cart.add}: ${product.name}`}
              className="group/add flex size-11 items-center justify-center rounded-full bg-main text-on-main shadow-sm shadow-main/30 transition duration-150 ease-out hover:bg-main-hover hover:shadow-md motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-90"
            >
              <PlusIcon className="size-5 transition duration-300 ease-out motion-safe:group-hover/add:rotate-90" />
            </button>
          ) : (
            <QuantityStepper
              product={product}
              quantity={quantity}
              onChange={(next) => changeQuantity(product, next)}
            />
          )}
        </div>
      </div>
    </article>
  )
}

export default ProductCard
