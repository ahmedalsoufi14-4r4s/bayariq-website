import { useState } from 'react'
import { useBranchChoice } from '../branch/BranchChoiceContext.js'
import { useBranchLabel } from '../branch/useBranchLabel.js'
import { useCart } from '../cart/CartContext.js'
import Breadcrumbs from '../components/Breadcrumbs.jsx'
import FavoriteButton from '../components/FavoriteButton.jsx'
import {
  AlertIcon,
  CartIcon,
  CheckIcon,
  PlusIcon,
  ShareIcon,
} from '../components/Icons.jsx'
import LoadError from '../components/LoadError.jsx'
import PageTitle from '../components/PageTitle.jsx'
import PickupOnlyBadge from '../components/PickupOnlyBadge.jsx'
import ProductImage from '../components/ProductImage.jsx'
import ProductName from '../components/ProductName.jsx'
import ProductRow from '../components/ProductRow.jsx'
import QuantityStepper from '../components/QuantityStepper.jsx'
import SectionHeading from '../components/SectionHeading.jsx'
import {
  BUTTON_ACCENT,
  BUTTON_OUTLINE,
  TEXT_BUTTON,
} from '../components/styles.js'
import categories from '../data/categories.json'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { getBranchesWith } from '../lib/branchProducts.js'
import { findSimilar, getBrand, getSize } from '../lib/catalog.js'
import { formatPrice, formatProductPrice } from '../lib/price.js'
import { categoryHash } from '../lib/routes.js'
import { fillIn } from '../lib/text.js'
import { useProducts } from '../products/ProductsContext.js'
import { useCategoryProducts } from '../products/useCategoryProducts.js'
import { useProduct } from '../products/useProduct.js'
import Link from '../router/Link.jsx'
import { usePageTitle } from '../router/usePageTitle.js'
import NotFoundPage from './NotFoundPage.jsx'

// How many similar products the row under the product shows.
const SIMILAR_COUNT = 12

// Shares the page's address: the phone's own share sheet where there is one (WhatsApp and the
// others), otherwise the address is copied. status says what happened, for the confirmation.
function ShareButton({ product }) {
  const { t } = useLanguage()
  const [status, setStatus] = useState('idle') // 'idle', 'copied' or 'failed'

  async function share() {
    const url = window.location.href
    if (navigator.share) {
      try {
        await navigator.share({ title: product.name, url })
      } catch {
        // The visitor closed the share sheet: nothing to do.
      }
      return
    }
    try {
      await navigator.clipboard.writeText(url)
      setStatus('copied')
    } catch {
      setStatus('failed')
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-x-3">
      <button
        type="button"
        onClick={share}
        className={`${BUTTON_OUTLINE} group min-h-11 px-4 text-sm`}
      >
        <ShareIcon className="size-5 motion-safe:group-hover:animate-wiggle" />
        {t.productPage.share}
      </button>
      {/* A small confirmation that slides in; screen readers read it too. */}
      <p role="status" className="text-sm">
        {status !== 'idle' && (
          <span className="inline-flex items-center gap-1 motion-safe:animate-appear">
            {status === 'copied' && (
              <CheckIcon className="size-4 text-main-ink" />
            )}
            {t.productPage[status]}
          </span>
        )}
      </p>
    </div>
  )
}

// Products like this one, for the row under it: the same brand first, then the rest of its
// category (findSimilar in src/lib/catalog.js).
function SimilarProducts({ product }) {
  const { t } = useLanguage()
  const { products } = useCategoryProducts(product.category)
  if (!products) return null
  const similar = findSimilar(product, products, SIMILAR_COUNT)
  if (similar.length === 0) return null

  return (
    <section aria-labelledby="similar-title" className="mt-12">
      <SectionHeading id="similar-title">
        {t.productPage.similar}
      </SectionHeading>
      <div className="mt-4">
        <ProductRow products={similar} label={t.productPage.similar} />
      </div>
    </section>
  )
}

// The chosen branch does not sell this product: says so (an icon and text, never color alone),
// lists the branches that do with their prices, and offers to change the branch.
function NotInBranch({ product }) {
  const { t } = useLanguage()
  const { branch, openChooser } = useBranchChoice()
  const branchLabel = useBranchLabel()
  const texts = t.productPage.unavailable
  const sellers = getBranchesWith(product, store.branches)

  return (
    <div className="space-y-3 rounded-2xl border border-line bg-surface p-4">
      <p className="flex items-center gap-2 text-lg font-bold">
        <AlertIcon className="size-6 shrink-0 text-main-ink" />
        {texts.title}
      </p>
      {sellers.length === 0 ? (
        <p>{texts.none}</p>
      ) : (
        <>
          <p>{fillIn(texts.text, { branch: branchLabel(branch) })}</p>
          <ul className="space-y-1">
            {sellers.map(({ branch: seller, price }) => (
              <li key={seller.id} className="flex justify-between gap-4">
                <span>{branchLabel(seller)}</span>
                <span className="font-bold text-main-ink">
                  {formatPrice(price, t.currency)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <button
        type="button"
        onClick={openChooser}
        className={`${BUTTON_OUTLINE} min-h-11 px-4`}
      >
        {texts.change}
      </button>
    </div>
  )
}

// product holds every branch's prices; the details show it as the chosen branch sells it.
function ProductDetails({ product: anyBranch }) {
  const { inBranch } = useProducts()
  const inChosenBranch = inBranch(anyBranch)
  const product = inChosenBranch ?? anyBranch
  const { t, localize } = useLanguage()
  const { add, getQuantity } = useCart()
  const [amount, setAmount] = useState(1)
  const inCart = getQuantity(product.id)
  const category = categories.find(({ id }) => id === product.category)
  const size = getSize(product.name)
  const brand = getBrand(product.name)
  usePageTitle(product.name)

  function addToCart() {
    add(product, amount)
    setAmount(1)
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pt-2 pb-16">
      <Breadcrumbs
        items={[
          ...(category
            ? [
                {
                  label: localize(category, 'name'),
                  to: categoryHash(category.id),
                },
              ]
            : []),
          { label: product.name },
        ]}
      />

      <div className="mt-2 grid gap-6 md:grid-cols-2 md:gap-10">
        <div className="overflow-hidden rounded-2xl bg-surface ring-1 ring-line">
          <ProductImage product={product} eager />
        </div>

        <div className="flex flex-col gap-4">
          <PageTitle className="text-xl leading-snug md:text-2xl">
            <ProductName product={product} />
          </PageTitle>
          {product.pickupOnly && <PickupOnlyBadge className="self-start" />}

          <dl className="space-y-2 text-sm">
            {size && (
              <div className="flex gap-2">
                <dt className="text-muted">{t.productPage.size}:</dt>
                <dd>
                  <bdi>{size}</bdi>
                </dd>
              </div>
            )}
            {brand && (
              <div className="flex gap-2">
                <dt className="text-muted">{t.productPage.brand}:</dt>
                <dd>
                  <bdi lang="ar">{brand.label}</bdi>
                </dd>
              </div>
            )}
            <div className="flex gap-2">
              <dt className="text-muted">{t.products.unit}:</dt>
              <dd>{t.products.units[product.unit] ?? product.unit}</dd>
            </div>
            {category && (
              <div className="flex gap-2">
                <dt className="text-muted">{t.products.category}:</dt>
                <dd>
                  <Link
                    to={categoryHash(category.id)}
                    className="text-main-ink underline underline-offset-4 hover:no-underline"
                  >
                    {localize(category, 'name')}
                  </Link>
                </dd>
              </div>
            )}
          </dl>

          {inChosenBranch ? (
            <div>
              <p className="text-3xl font-bold text-main-ink">
                {formatProductPrice(product, t)}
              </p>
              {product.price !== null && (
                <p className="mt-1 text-sm text-muted">{t.productPage.vat}</p>
              )}
            </div>
          ) : (
            <NotInBranch product={product} />
          )}

          {/* How many to add, then the one red button of the page. */}
          {inChosenBranch && (
            <div className="flex flex-wrap items-center gap-3">
              <QuantityStepper
                product={product}
                quantity={amount}
                onChange={setAmount}
                look="outline"
                min={1}
              />
              <button
                type="button"
                onClick={addToCart}
                className={`${BUTTON_ACCENT} min-h-12 flex-1 px-6 py-3`}
              >
                <PlusIcon className="size-5" />
                {t.cart.add}
              </button>
            </div>
          )}
          {/* A small confirmation that slides in again after each Add to cart (a new key). */}
          {inCart > 0 && (
            <p
              key={inCart}
              className="flex flex-wrap items-center gap-x-3 text-sm font-bold text-main-ink motion-safe:animate-appear"
            >
              <span className="inline-flex items-center gap-1">
                <CartIcon className="size-5" />
                {fillIn(t.productPage.inCart, { count: inCart })}
              </span>
              <Link to="#/cart" className={TEXT_BUTTON}>
                {t.productPage.toCart}
              </Link>
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <FavoriteButton
              product={product}
              withText
              className="border border-line px-4 text-sm hover:border-main-ink hover:bg-main-soft"
            />
            <ShareButton product={product} />
          </div>
        </div>
      </div>

      <SimilarProducts product={product} />
    </div>
  )
}

// A product's own page (#/product/1030757?category=dairy).
function ProductPage({ route }) {
  const { product, status, tryAgain } = useProduct(
    route.params.id,
    route.query.category,
  )

  if (status === 'missing') return <NotFoundPage />
  if (status === 'failed') {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12">
        <LoadError onRetry={tryAgain} />
      </div>
    )
  }
  if (status === 'loading') {
    // Pulsing boxes in the shape of the page while it loads: the breadcrumb trail's 44px line,
    // then the picture and the details in the same grid as the real page, so the picture does
    // not move when the product arrives.
    return (
      <div aria-hidden="true" className="mx-auto max-w-6xl px-4 pt-2 pb-16">
        <div className="h-11" />
        <div className="mt-2 grid gap-6 md:grid-cols-2 md:gap-10">
          <div className="aspect-square rounded-2xl bg-main-soft motion-safe:animate-pulse" />
          <div className="space-y-4">
            <div className="h-8 rounded-full bg-main-soft motion-safe:animate-pulse" />
            <div className="h-8 w-1/3 rounded-full bg-main-soft motion-safe:animate-pulse" />
          </div>
        </div>
      </div>
    )
  }
  return <ProductDetails product={product} />
}

export default ProductPage
