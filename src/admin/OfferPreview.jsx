import { ClockIcon, TagIcon } from '../components/Icons.jsx'
import Photo from '../components/Photo.jsx'
import ProductImage from '../components/ProductImage.jsx'
import { BUTTON_MAIN, CARD } from '../components/styles.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { getOfferImageUrl } from '../lib/backend/admin.js'
import { formatDate } from '../lib/offers.js'
import { formatPrice } from '../lib/price.js'
import { fillIn } from '../lib/text.js'

// How many of the offer's products the preview shows (the page shows all of them).
const PRODUCTS_SHOWN = 4

// The lowest price the offer's branches charge for a product, with "from" when they differ.
function previewPrice(product, branchIds, t) {
  const prices = branchIds
    .map((id) => product.prices?.[id])
    .filter((price) => price !== undefined)
  if (prices.length === 0) return ''
  const lowest = Math.min(...prices)
  const text = formatPrice(lowest, t.currency)
  return prices.some((price) => price !== lowest)
    ? fillIn(t.products.priceFrom, { price: text })
    : text
}

// What the shop will show for an offer, drawn with the shop's own look: the card on the home page
// (picture, name, details, last day and the button), and below it the first products as they
// will be listed on the offer's page. The preview is always in Arabic, the shop's main language.
// offer is the draft from the wizard; products are the chosen products (in order); priceBranchIds
// are the branches whose prices count.
function OfferPreview({ offer, products, priceBranchIds }) {
  const { t } = useLanguage()
  const texts = t.admin.preview
  const title = offer.titleAr.trim() || texts.noTitle
  const details = offer.detailsAr.trim()

  return (
    <div className="space-y-5">
      <section aria-labelledby="preview-home-title" className="space-y-2">
        <h3 id="preview-home-title" className="font-bold">
          {texts.home}
        </h3>
        <article
          lang="ar"
          dir="rtl"
          className={`flex max-w-sm flex-col text-ink ${CARD}`}
        >
          <Photo
            src={offer.image ? getOfferImageUrl(offer.image) : null}
            alt={title}
            width={640}
            height={360}
            className="aspect-video w-full rounded-t-2xl object-cover"
            fallback={
              <div className="flex aspect-video w-full items-center justify-center rounded-t-2xl bg-main-soft text-main-ink">
                <TagIcon className="size-12" />
              </div>
            }
          />
          <div className="flex flex-col gap-2 p-5">
            <h4 className="text-lg font-bold">{title}</h4>
            {details && <p className="text-muted">{details}</p>}
            <p className="flex items-center gap-1.5 pt-2 text-sm font-bold text-main-ink">
              <ClockIcon className="size-4" />
              <span>
                {t.offers.validUntil}{' '}
                <time dateTime={offer.endsOn}>
                  {formatDate(offer.endsOn, t.dateLocale)}
                </time>
              </span>
            </p>
            {products.length > 0 && (
              <span className={`${BUTTON_MAIN} mt-1 px-5 py-2`}>
                {t.offers.viewProducts}
              </span>
            )}
          </div>
        </article>
      </section>

      <section aria-labelledby="preview-page-title" className="space-y-2">
        <h3 id="preview-page-title" className="font-bold">
          {texts.page}
        </h3>
        {products.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line p-4 text-muted">
            {texts.noProducts}
          </p>
        ) : (
          <>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {products.slice(0, PRODUCTS_SHOWN).map((product) => (
                <li
                  key={product.id}
                  className="space-y-2 rounded-2xl border border-line bg-surface p-2"
                >
                  <ProductImage
                    product={product}
                    small
                    className="w-full rounded-lg"
                  />
                  <p className="line-clamp-2 text-sm font-bold">
                    <bdi>{product.name}</bdi>
                  </p>
                  <p className="text-sm text-main-ink">
                    {previewPrice(product, priceBranchIds, t)}
                  </p>
                </li>
              ))}
            </ul>
            {products.length > PRODUCTS_SHOWN && (
              <p className="text-sm text-muted">
                {fillIn(texts.andMore, {
                  count: products.length - PRODUCTS_SHOWN,
                })}
              </p>
            )}
          </>
        )}
      </section>
    </div>
  )
}

export default OfferPreview
