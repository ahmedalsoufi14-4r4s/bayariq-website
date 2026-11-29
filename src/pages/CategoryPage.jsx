import { useMemo, useState } from 'react'
import Breadcrumbs from '../components/Breadcrumbs.jsx'
import CatalogFilters from '../components/CatalogFilters.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { CloseIcon, FilterIcon, SearchIcon } from '../components/Icons.jsx'
import LoadError from '../components/LoadError.jsx'
import PageTitle from '../components/PageTitle.jsx'
import ProductGrid from '../components/ProductGrid.jsx'
import ProductSkeletons from '../components/ProductSkeletons.jsx'
import ShowMore from '../components/ShowMore.jsx'
import SortTabs from '../components/SortTabs.jsx'
import { BUTTON_OUTLINE, TEXT_BUTTON } from '../components/styles.js'
import categories from '../data/categories.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import {
  countPriceRanges,
  filterCatalog,
  listBrands,
  PRICE_RANGES,
  SORTS,
  sortProducts,
} from '../lib/catalog.js'
import { categoryHash } from '../lib/routes.js'
import { fillIn } from '../lib/text.js'
import { useCategoryProducts } from '../products/useCategoryProducts.js'
import { useRouter } from '../router/RouterContext.js'
import { usePageTitle } from '../router/usePageTitle.js'
import NotFoundPage from './NotFoundPage.jsx'

// How many cards show at first, and how many "show more" adds.
const PAGE_SIZE = 24

// The choices of the page live in its address (#/category/dairy?sort=price-low&brand=نادك),
// so Back, a reload and a shared link keep them. Unknown values fall back to the defaults.
function readChoices(query) {
  return {
    sort: SORTS.includes(query.sort) ? query.sort : SORTS[0],
    brandKeys: query.brand ? query.brand.split(',') : [],
    priceRange: PRICE_RANGES.some(({ id }) => id === query.price)
      ? query.price
      : '',
    limit: Math.max(Number(query.show) || PAGE_SIZE, PAGE_SIZE),
  }
}

function CategoryProducts({ category, query }) {
  const { t, localize } = useLanguage()
  const { navigate } = useRouter()
  const { products, hasFailed, tryAgain } = useCategoryProducts(category.id)
  const [areFiltersOpen, setAreFiltersOpen] = useState(false)
  const name = localize(category, 'name')
  usePageTitle(name)

  const { sort, brandKeys, priceRange, limit } = readChoices(query)
  const all = useMemo(() => products ?? [], [products])
  // useMemo works the brands out once per category, not on every change of a filter.
  const brands = useMemo(() => listBrands(all), [all])
  const ranges = countPriceRanges(filterCatalog(all, { brandKeys }))
  const found = sortProducts(
    filterCatalog(all, { brandKeys, priceRange }),
    sort,
  )
  const activeCount = brandKeys.length + (priceRange ? 1 : 0)

  // Writes the new choices into the address without a new step in the history, so Back still
  // leaves the page. A new filter or sort starts again from the first cards.
  function change(next) {
    const choices = { sort, brandKeys, priceRange, limit: PAGE_SIZE, ...next }
    navigate(
      categoryHash(category.id, {
        sort: choices.sort === SORTS[0] ? '' : choices.sort,
        brand: choices.brandKeys.join(','),
        price: choices.priceRange,
        show: choices.limit > PAGE_SIZE ? choices.limit : '',
      }),
      { replace: true },
    )
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pt-2 pb-16">
      <Breadcrumbs items={[{ label: name }]} />
      <PageTitle>{name}</PageTitle>
      {/* aria-live reads the new count after each filter. */}
      <p aria-live="polite" className="mt-1 text-sm text-muted">
        {products
          ? fillIn(t.listing.count, { count: found.length })
          : t.products.loading}
      </p>

      {hasFailed && (
        <div className="mt-6">
          <LoadError onRetry={tryAgain} />
        </div>
      )}
      {!products && !hasFailed && <ProductSkeletons count={8} />}

      {products && (
        <div className="mt-4 grid items-start gap-6 lg:grid-cols-[15rem_1fr]">
          {/* The filters: a sidebar from lg up; on smaller screens they open under a button. */}
          <div className="lg:sticky lg:top-24">
            <button
              type="button"
              aria-expanded={areFiltersOpen}
              aria-controls="catalog-filters"
              onClick={() => setAreFiltersOpen(!areFiltersOpen)}
              className={`${BUTTON_OUTLINE} group min-h-11 px-4 text-sm lg:hidden`}
            >
              <FilterIcon className="size-5 motion-safe:group-hover:animate-wiggle" />
              {t.filters.button}
              {activeCount > 0 && ` (${activeCount})`}
            </button>
            <section
              id="catalog-filters"
              aria-label={t.filters.title}
              className={`${areFiltersOpen ? 'block' : 'hidden'} mt-3 rounded-2xl bg-surface p-4 shadow-sm ring-1 ring-line lg:mt-0 lg:block`}
            >
              <CatalogFilters
                brands={brands}
                ranges={ranges}
                selected={{ brandKeys, priceRange }}
                onChange={change}
              />
            </section>
          </div>

          <div className="min-w-0">
            <SortTabs
              selected={sort}
              onSelect={(next) => change({ sort: next })}
            />

            {/* The chosen filters, each with a button that takes it off. */}
            {activeCount > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {brands
                  .filter((brand) => brandKeys.includes(brand.key))
                  .map((brand) => (
                    <button
                      key={brand.key}
                      type="button"
                      onClick={() =>
                        change({
                          brandKeys: brandKeys.filter(
                            (key) => key !== brand.key,
                          ),
                        })
                      }
                      aria-label={`${t.filters.remove} ${brand.label}`}
                      className="group flex min-h-11 items-center gap-1.5 rounded-full bg-main-soft px-4 text-sm text-main-ink transition duration-150 ease-out hover:bg-main hover:text-on-main motion-safe:active:scale-97"
                    >
                      <bdi lang="ar">{brand.label}</bdi>
                      <CloseIcon className="size-4 transition duration-300 ease-out motion-safe:group-hover:rotate-90" />
                    </button>
                  ))}
                <button
                  type="button"
                  onClick={() => change({ brandKeys: [], priceRange: '' })}
                  className={TEXT_BUTTON}
                >
                  {t.filters.clear}
                </button>
              </div>
            )}

            {/* A hidden heading keeps the heading levels in order: h1, then h2, then the cards' h3. */}
            <h2 className="sr-only">{t.listing.products}</h2>
            <div className="mt-4">
              {found.length === 0 ? (
                <EmptyState Icon={SearchIcon} text={t.filters.noResults}>
                  <button
                    type="button"
                    onClick={() => change({ brandKeys: [], priceRange: '' })}
                    className={`${BUTTON_OUTLINE} px-5 py-2`}
                  >
                    {t.filters.clear}
                  </button>
                </EmptyState>
              ) : (
                <>
                  <ProductGrid products={found.slice(0, limit)} />
                  <ShowMore
                    shown={Math.min(limit, found.length)}
                    total={found.length}
                    onShowMore={() => change({ limit: limit + PAGE_SIZE })}
                  />
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// A category's own page (#/category/dairy). An unknown category shows "page not found".
function CategoryPage({ route }) {
  const category = categories.find(({ id }) => id === route.params.id)
  if (!category) return <NotFoundPage />
  return <CategoryProducts category={category} query={route.query} />
}

export default CategoryPage
