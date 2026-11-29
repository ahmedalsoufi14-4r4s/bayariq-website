import { useMemo, useState } from 'react'
import Breadcrumbs from '../components/Breadcrumbs.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { CategoryIcon, SearchIcon } from '../components/Icons.jsx'
import LoadError from '../components/LoadError.jsx'
import PageTitle from '../components/PageTitle.jsx'
import ProductGrid from '../components/ProductGrid.jsx'
import ProductSkeletons from '../components/ProductSkeletons.jsx'
import ShowMore from '../components/ShowMore.jsx'
import categories from '../data/categories.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { filterCategories, filterProducts } from '../lib/productSearch.js'
import { categoryHash } from '../lib/routes.js'
import { fillIn } from '../lib/text.js'
import { useAllProducts } from '../products/useAllProducts.js'
import Link from '../router/Link.jsx'
import { usePageTitle } from '../router/usePageTitle.js'

// How many cards show at first, and how many "show more" adds.
const PAGE_SIZE = 24

// The results of one search. The categories load one after another, and the results found so far
// show right away (the count says when it is still searching).
function SearchResults({ query }) {
  const { t, localize } = useLanguage()
  const { products, isComplete, hasFailed, tryAgain } = useAllProducts()
  const [limit, setLimit] = useState(PAGE_SIZE)
  // useMemo keeps the results until the products or the words change.
  const found = useMemo(
    () => filterProducts(products, query),
    [products, query],
  )
  const matchingCategories = filterCategories(categories, query)
  const title = fillIn(t.searchPage.title, { query })
  usePageTitle(title)

  return (
    <div className="mx-auto max-w-6xl px-4 pt-2 pb-16">
      <Breadcrumbs items={[{ label: title }]} />
      <PageTitle>{title}</PageTitle>
      {/* aria-busy makes screen readers wait while the count still grows. */}
      <p
        aria-live="polite"
        aria-busy={!isComplete}
        className="mt-1 text-sm text-muted"
      >
        {fillIn(t.listing.count, { count: found.length })}
        {!isComplete && ` · ${t.search.searching}`}
      </p>

      {matchingCategories.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-2">
          {matchingCategories.map((category) => (
            <li key={category.id}>
              <Link
                to={categoryHash(category.id)}
                className="group flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm transition duration-150 ease-out hover:border-main-ink hover:bg-main-soft motion-safe:active:scale-97"
              >
                <CategoryIcon
                  name={category.icon}
                  className="size-5 text-main-ink motion-safe:group-hover:animate-wiggle"
                />
                {localize(category, 'name')}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6">
        {hasFailed && <LoadError onRetry={tryAgain} />}
        {found.length === 0 && !isComplete && !hasFailed && (
          <ProductSkeletons count={8} />
        )}
        {found.length === 0 && isComplete && (
          <EmptyState Icon={SearchIcon} text={t.searchPage.noResults} />
        )}
        {found.length > 0 && (
          <>
            <ProductGrid products={found.slice(0, limit)} />
            <ShowMore
              shown={Math.min(limit, found.length)}
              total={found.length}
              onShowMore={() => setLimit(limit + PAGE_SIZE)}
            />
          </>
        )}
      </div>
    </div>
  )
}

// The search page without words, for example opened from an old link.
function EmptySearch() {
  const { t } = useLanguage()
  usePageTitle(t.searchPage.empty)

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <PageTitle className="text-center">{t.searchPage.empty}</PageTitle>
      <div className="mt-6">
        <EmptyState Icon={SearchIcon} text={t.searchPage.emptyText} />
      </div>
    </div>
  )
}

// The search page (#/search?q=حليب). The search bar in the header leads here.
// A new key starts the results fresh (back to the first page of cards) for every new search.
function SearchPage({ route }) {
  const query = (route.query.q ?? '').trim()
  if (query === '') return <EmptySearch />
  return <SearchResults key={query} query={query} />
}

export default SearchPage
