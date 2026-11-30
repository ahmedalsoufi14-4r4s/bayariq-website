import { useEffect, useRef, useState } from 'react'
import CategoryTiles from '../components/CategoryTiles.jsx'
import HomeBanner from '../components/HomeBanner.jsx'
import { ChevronIcon } from '../components/Icons.jsx'
import LoadError from '../components/LoadError.jsx'
import ProductRow from '../components/ProductRow.jsx'
import ReorderCard from '../components/ReorderCard.jsx'
import SectionHeading from '../components/SectionHeading.jsx'
import categories from '../data/categories.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { rowProducts } from '../lib/catalog.js'
import { categoryHash } from '../lib/routes.js'
import { useProducts } from '../products/ProductsContext.js'
import Link from '../router/Link.jsx'
import { usePageTitle } from '../router/usePageTitle.js'
import Offers from '../sections/Offers.jsx'

// The categories that get a row on the home page, in this order, after the featured products.
const ROW_CATEGORIES = [
  'dairy',
  'beverages',
  'spices',
  'sweets',
  'canned',
  'tea-coffee',
  'oils',
  'frozen',
  'cleaning',
  'personal-care',
]

// How many products a row shows. "عرض الكل" leads to the rest.
const ROW_SIZE = 12

// Pulsing boxes in the place of a row of cards, while its products load. Each box is exactly
// as tall as a product card (ProductCard.jsx): its square picture (160px, or 192px from sm up)
// plus 172px of text and buttons, which never changes because every line of the card has a fixed
// height. So nothing on the page moves when the cards arrive. One plain box per card keeps the
// page light: the home page has ten of these rows.
function RowSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="-mx-4 flex gap-3 overflow-hidden px-4 pt-2 pb-4"
    >
      {Array.from({ length: 6 }, (_, index) => (
        <div
          key={index}
          className="h-[332px] w-40 shrink-0 rounded-2xl bg-main-soft motion-safe:animate-pulse sm:h-[364px] sm:w-48"
        />
      ))}
    </div>
  )
}

// A row's title, with "عرض الكل" on the end side when the row has a page of its own.
function RowHeading({ id, title, to }) {
  const { t } = useLanguage()

  return (
    <div className="flex items-end justify-between gap-4">
      <SectionHeading id={id}>{title}</SectionHeading>
      {to && (
        <Link
          to={to}
          aria-label={`${t.home.seeAll}: ${title}`}
          className="group flex min-h-11 shrink-0 items-center gap-1 font-bold text-main-ink underline-offset-4 hover:underline motion-safe:active:scale-95"
        >
          {t.home.seeAll}
          <ChevronIcon className="size-4 transition duration-150 ease-out motion-safe:group-hover:ltr:translate-x-1 motion-safe:group-hover:rtl:-translate-x-1" />
        </Link>
      )}
    </div>
  )
}

// One category as a row of cards: its products with a photo first, without the featured ones,
// which have their own row above (shownIds). Its file loads only when the row comes near the
// screen (400px before), so the page itself stays light. An IntersectionObserver says when,
// without code running on every scroll.
function CategoryRow({ category, shownIds }) {
  const { localize } = useLanguage()
  const { byCategory, loadCategory } = useProducts()
  const [isNear, setIsNear] = useState(false)
  const rowRef = useRef(null)
  const title = localize(category, 'name')
  const titleId = `row-${category.id}`

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setIsNear(true)
        observer.disconnect()
      },
      { rootMargin: '400px 0px' },
    )
    observer.observe(rowRef.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    // When it fails (offline), the row keeps its pulsing boxes; the category page tries again.
    if (isNear) loadCategory(category.id).catch(() => {})
  }, [isNear, category.id, loadCategory])

  const products = byCategory[category.id]
  return (
    // content-visibility: auto lets the browser skip drawing the row while it is far off
    // screen, which keeps the home page quick on phones. contain-intrinsic-size gives it a
    // stand-in height until then: the real height of a row (its title, and a row of cards of
    // 332px, or 364px from sm up), so the page does not grow or shrink when a row is drawn.
    // auto: once drawn, the row keeps the height it really had.
    <section
      ref={rowRef}
      aria-labelledby={titleId}
      className="[contain-intrinsic-size:auto_412px] [content-visibility:auto] sm:[contain-intrinsic-size:auto_444px] md:[contain-intrinsic-size:auto_448px]"
    >
      <RowHeading id={titleId} title={title} to={categoryHash(category.id)} />
      <div className="mt-2">
        {products ? (
          <ProductRow
            products={rowProducts(products, shownIds, ROW_SIZE)}
            label={title}
          />
        ) : (
          <RowSkeleton />
        )}
      </div>
    </section>
  )
}

// The home page: the rotating banner, the last order (once there is one), every category as a
// tile, then rows of products: the featured ones, then the main categories. The offers band only
// shows while there are offers.
function HomePage() {
  const { t } = useLanguage()
  const { status, featured, retry } = useProducts()
  usePageTitle(null)
  // The featured products have their own row, so the category rows leave them out.
  const featuredIds = new Set(featured.map((product) => product.id))

  function showFeatured() {
    document.getElementById('featured-row').scrollIntoView()
  }

  return (
    <>
      <HomeBanner onBrowse={showFeatured} />
      <Offers />
      <div className="mx-auto max-w-6xl space-y-12 px-4 pt-6 pb-16">
        <ReorderCard goToCart />

        <section aria-labelledby="categories-heading">
          <SectionHeading id="categories-heading">
            {t.home.categories}
          </SectionHeading>
          <div className="mt-4 sm:mt-6">
            <CategoryTiles />
          </div>
        </section>

        <section
          id="featured-row"
          aria-labelledby="featured-heading"
          className="scroll-mt-40"
        >
          <RowHeading id="featured-heading" title={t.home.featured} />
          <div className="mt-2">
            {status === 'loading' && <RowSkeleton />}
            {status === 'failed' && <LoadError onRetry={retry} />}
            {status === 'ready' && (
              <ProductRow products={featured} label={t.home.featured} />
            )}
          </div>
        </section>

        {ROW_CATEGORIES.map((id) => (
          <CategoryRow
            key={id}
            category={categories.find((category) => category.id === id)}
            shownIds={featuredIds}
          />
        ))}
      </div>
    </>
  )
}

export default HomePage
