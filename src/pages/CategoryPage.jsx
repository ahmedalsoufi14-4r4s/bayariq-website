import { useState } from 'react'
import Breadcrumbs from '../components/Breadcrumbs.jsx'
import LoadError from '../components/LoadError.jsx'
import PageTitle from '../components/PageTitle.jsx'
import ProductGrid from '../components/ProductGrid.jsx'
import ProductSkeletons from '../components/ProductSkeletons.jsx'
import ShowMore from '../components/ShowMore.jsx'
import categories from '../data/categories.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { fillIn } from '../lib/text.js'
import { useCategoryProducts } from '../products/useCategoryProducts.js'
import { usePageTitle } from '../router/usePageTitle.js'
import NotFoundPage from './NotFoundPage.jsx'

// How many cards show at first, and how many "show more" adds.
const PAGE_SIZE = 24

function CategoryProducts({ category }) {
  const { t, localize } = useLanguage()
  const { products, hasFailed, tryAgain } = useCategoryProducts(category.id)
  const [limit, setLimit] = useState(PAGE_SIZE)
  const name = localize(category, 'name')
  usePageTitle(name)

  return (
    <div className="mx-auto max-w-6xl px-4 pt-2 pb-16">
      <Breadcrumbs items={[{ label: name }]} />
      <PageTitle>{name}</PageTitle>
      {/* aria-live reads the count once the products have loaded. */}
      <p aria-live="polite" className="mt-1 text-sm text-muted">
        {products
          ? fillIn(t.listing.count, { count: products.length })
          : t.products.loading}
      </p>

      <div className="mt-6">
        {hasFailed && <LoadError onRetry={tryAgain} />}
        {!products && !hasFailed && <ProductSkeletons count={8} />}
        {products && (
          <>
            <ProductGrid products={products.slice(0, limit)} />
            <ShowMore
              shown={Math.min(limit, products.length)}
              total={products.length}
              onShowMore={() => setLimit(limit + PAGE_SIZE)}
            />
          </>
        )}
      </div>
    </div>
  )
}

// A category's own page (#/category/dairy). An unknown category shows "page not found".
function CategoryPage({ route }) {
  const category = categories.find(({ id }) => id === route.params.id)
  if (!category) return <NotFoundPage />
  return <CategoryProducts category={category} />
}

export default CategoryPage
