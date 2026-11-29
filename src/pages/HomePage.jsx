import CategoryTiles from '../components/CategoryTiles.jsx'
import LoadError from '../components/LoadError.jsx'
import ProductGrid from '../components/ProductGrid.jsx'
import ProductSkeletons from '../components/ProductSkeletons.jsx'
import SectionHeading from '../components/SectionHeading.jsx'
import { useLanguage } from '../i18n/LanguageContext.js'
import { useProducts } from '../products/ProductsContext.js'
import { usePageTitle } from '../router/usePageTitle.js'
import Hero from '../sections/Hero.jsx'
import Highlights from '../sections/Highlights.jsx'
import Offers from '../sections/Offers.jsx'

// The home page: the hero, every category, and the featured products.
function HomePage() {
  const { t } = useLanguage()
  const { status, featured, retry } = useProducts()
  usePageTitle(null)

  return (
    <>
      <Hero />
      <Highlights />
      <Offers />
      <section
        id="home-categories"
        aria-labelledby="categories-heading"
        className="mx-auto max-w-6xl px-4 py-12"
      >
        <SectionHeading id="categories-heading">
          {t.home.categories}
        </SectionHeading>
        <div className="mt-6">
          <CategoryTiles />
        </div>
      </section>
      <section
        aria-labelledby="featured-heading"
        className="mx-auto max-w-6xl px-4 pb-16"
      >
        <SectionHeading id="featured-heading">{t.home.featured}</SectionHeading>
        <div className="mt-6">
          {status === 'loading' && <ProductSkeletons count={8} />}
          {status === 'failed' && <LoadError onRetry={retry} />}
          {status === 'ready' && <ProductGrid products={featured} />}
        </div>
      </section>
    </>
  )
}

export default HomePage
