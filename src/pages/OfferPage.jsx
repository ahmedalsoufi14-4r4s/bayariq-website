import Breadcrumbs from '../components/Breadcrumbs.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { ClockIcon, TagIcon } from '../components/Icons.jsx'
import PageTitle from '../components/PageTitle.jsx'
import ProductGrid from '../components/ProductGrid.jsx'
import { BUTTON_MAIN } from '../components/styles.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { formatDate, getOfferProducts } from '../lib/offers.js'
import { fillIn } from '../lib/text.js'
import { useProducts } from '../products/ProductsContext.js'
import { useLoadCategories } from '../products/useLoadCategories.js'
import Link from '../router/Link.jsx'
import { usePageTitle } from '../router/usePageTitle.js'
import {
  useSettingsStatus,
  useVisibleOffers,
} from '../settings/SettingsContext.js'

// Pulsing boxes in the place of the product cards while their category files load. As tall as a
// real card (see ProductCard.jsx), so nothing moves when the cards arrive.
function GridSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
    >
      {Array.from({ length: 5 }, (_, index) => (
        <div
          key={index}
          className="h-[332px] rounded-2xl bg-main-soft motion-safe:animate-pulse sm:h-[364px]"
        />
      ))}
    </div>
  )
}

// An offer's page (#/offer/<id>): its title, details and last day, and its products at their usual
// prices (no special prices in version 1: an offer picks products, among them the POS's own offer
// items). The products come from the category files, which load here; the chosen branch's prices
// show, and the products it does not sell are counted, not listed. An offer that ended, is for
// other branches, or never existed shows a friendly message, never a blank page.
function OfferPage({ route }) {
  const { t, localize } = useLanguage()
  const status = useSettingsStatus()
  const offers = useVisibleOffers()
  const { rawByCategory, branchId } = useProducts()
  const offer = offers.find((item) => item.id === route.params.id) ?? null
  const title = offer ? localize(offer, 'title') : t.offers.page.goneTitle
  // An offer of offers.json has no list of products.
  const items = offer?.items ?? []
  useLoadCategories(items.map((item) => item.category))
  usePageTitle(title)

  // The database has not answered yet: the offer may still turn up.
  if (!offer && status === 'loading') {
    return (
      <div className="mx-auto max-w-6xl px-4 pt-2 pb-16">
        <div className="mt-6 h-40 rounded-2xl bg-main-soft motion-safe:animate-pulse" />
      </div>
    )
  }

  if (!offer) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <PageTitle className="text-center">{t.offers.page.goneTitle}</PageTitle>
        <div className="mt-6">
          <EmptyState Icon={TagIcon} text={t.offers.page.gone}>
            <Link to="#/" className={`${BUTTON_MAIN} px-5 py-2`}>
              {t.offers.page.home}
            </Link>
          </EmptyState>
        </div>
      </div>
    )
  }

  const { products, unavailable, missing } = getOfferProducts(
    items,
    rawByCategory,
    branchId,
  )
  const details = localize(offer, 'details')

  return (
    <div className="mx-auto max-w-6xl px-4 pt-2 pb-16">
      <Breadcrumbs items={[{ label: title }]} />
      <PageTitle>{title}</PageTitle>
      {details && <p className="mt-2 max-w-2xl text-muted">{details}</p>}
      <p className="mt-2 flex items-center gap-1.5 text-sm font-bold text-main-ink">
        <ClockIcon className="size-4" />
        <span>
          {t.offers.validUntil}{' '}
          <time dateTime={offer.validUntil}>
            {formatDate(offer.validUntil, t.dateLocale)}
          </time>
        </span>
      </p>

      <div className="mt-6">
        {items.length === 0 && (
          <EmptyState Icon={TagIcon} text={t.offers.page.noProducts} />
        )}
        {items.length > 0 && missing > 0 && products.length === 0 && (
          <GridSkeleton />
        )}
        {products.length > 0 && (
          <>
            <p className="mb-3 text-sm text-muted">
              {fillIn(t.offers.page.count, { count: products.length })}.{' '}
              {t.offers.page.usualPrices}
            </p>
            <ProductGrid products={products} />
          </>
        )}
        {items.length > 0 &&
          missing === 0 &&
          products.length === 0 &&
          unavailable > 0 && (
            <EmptyState Icon={TagIcon} text={t.offers.page.noneInBranch} />
          )}
        {products.length > 0 && unavailable > 0 && (
          <p className="mt-4 text-sm text-muted">
            {fillIn(t.offers.page.unavailable, { count: unavailable })}
          </p>
        )}
      </div>
    </div>
  )
}

export default OfferPage
