import Breadcrumbs from '../components/Breadcrumbs.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { HeartIcon } from '../components/Icons.jsx'
import PageTitle from '../components/PageTitle.jsx'
import ProductGrid from '../components/ProductGrid.jsx'
import { BUTTON_MAIN } from '../components/styles.js'
import { useFavorites } from '../favorites/FavoritesContext.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { getFavoriteProducts } from '../lib/favorites.js'
import { fillIn } from '../lib/text.js'
import { useProducts } from '../products/ProductsContext.js'
import { useLoadCategories } from '../products/useLoadCategories.js'
import Link from '../router/Link.jsx'
import { usePageTitle } from '../router/usePageTitle.js'

// The favorites page (#/favorites): the products the visitor marked with the heart, newest
// first. Their categories load, so the prices are today's.
function FavoritesPage() {
  const { t } = useLanguage()
  const { favorites } = useFavorites()
  const { byCategory } = useProducts()
  useLoadCategories(favorites.map((product) => product.category))
  usePageTitle(t.favorites.title)
  const products = getFavoriteProducts(favorites, byCategory)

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
        {products.length === 0 ? (
          <EmptyState Icon={HeartIcon} text={t.favorites.empty}>
            <Link to="#/" className={`${BUTTON_MAIN} px-5 py-2`}>
              {t.cart.browse}
            </Link>
          </EmptyState>
        ) : (
          <ProductGrid products={products} />
        )}
      </div>
    </div>
  )
}

export default FavoritesPage
