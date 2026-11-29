import Breadcrumbs from '../components/Breadcrumbs.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { HeartIcon } from '../components/Icons.jsx'
import PageTitle from '../components/PageTitle.jsx'
import ProductGrid from '../components/ProductGrid.jsx'
import { BUTTON_MAIN } from '../components/styles.js'
import { useFavorites } from '../favorites/FavoritesContext.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { getFavoriteProducts } from '../lib/favorites.js'
import { productHash } from '../lib/routes.js'
import { fillIn } from '../lib/text.js'
import { useProducts } from '../products/ProductsContext.js'
import { useLoadCategories } from '../products/useLoadCategories.js'
import Link from '../router/Link.jsx'
import { usePageTitle } from '../router/usePageTitle.js'

// The favorites page (#/favorites): the products the visitor marked with the heart, newest
// first. Their categories load, so the prices are today's, those of the chosen branch. The
// favorites that branch does not sell are listed under the grid, as links to their pages.
function FavoritesPage() {
  const { t } = useLanguage()
  const { favorites } = useFavorites()
  const { rawByCategory, branchId } = useProducts()
  useLoadCategories(favorites.map((product) => product.category))
  usePageTitle(t.favorites.title)
  const { products, unavailable } = getFavoriteProducts(
    favorites,
    rawByCategory,
    branchId,
  )

  return (
    <div className="mx-auto max-w-6xl px-4 pt-2 pb-16">
      <Breadcrumbs items={[{ label: t.favorites.title }]} />
      <PageTitle>{t.favorites.title}</PageTitle>
      {products.length > 0 && (
        <p className="mt-1 text-sm text-muted">
          {fillIn(t.listing.count, { count: products.length })}
        </p>
      )}
      <div className="mt-6">
        {products.length === 0 && unavailable.length === 0 ? (
          <EmptyState Icon={HeartIcon} text={t.favorites.empty}>
            <Link to="#/" className={`${BUTTON_MAIN} px-5 py-2`}>
              {t.cart.browse}
            </Link>
          </EmptyState>
        ) : (
          <ProductGrid products={products} />
        )}
        {unavailable.length > 0 && (
          <section className="mt-8">
            <h2 className="font-bold">
              {fillIn(t.favorites.unavailable, { count: unavailable.length })}
            </h2>
            <ul className="mt-2">
              {unavailable.map((product) => (
                <li key={product.id}>
                  <Link
                    to={productHash(product)}
                    className="inline-flex min-h-11 items-center text-main-ink underline underline-offset-4 hover:no-underline"
                  >
                    {product.name}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  )
}

export default FavoritesPage
