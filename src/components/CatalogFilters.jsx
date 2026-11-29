import { useState } from 'react'
import { useLanguage } from '../i18n/LanguageContext.js'
import { fillIn } from '../lib/text.js'
import { TEXT_BUTTON } from './styles.js'

// How many brands show before "show all brands".
const SHORT_LIST = 8

// A choice row: the whole row can be clicked, 44px tall for fingers. It lights up under the
// pointer and while pressed, and shrinks a little then.
const CHOICE =
  'flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 transition duration-150 ease-out hover:bg-main-soft active:bg-main-soft motion-safe:active:scale-98'

// "Less than 10 SAR", "10 – 25 SAR", "100 SAR or more".
function rangeLabel(range, texts, currency) {
  if (range.from === 0) return fillIn(texts.under, { to: range.to, currency })
  if (range.to === Infinity) {
    return fillIn(texts.over, { from: range.from, currency })
  }
  return fillIn(texts.between, { from: range.from, to: range.to, currency })
}

// The filters of a category page: brands (derived from the product names, only those with at
// least 3 products) as checkboxes, and price ranges as radio buttons. brands and ranges come with
// their product counts. selected is { brandKeys, priceRange }; onChange gets the new one.
function CatalogFilters({ brands, ranges, selected, onChange }) {
  const { t } = useLanguage()
  const texts = t.filters
  const [showAllBrands, setShowAllBrands] = useState(false)
  // Chosen brands stay in the short list, so a choice never disappears from sight.
  const shownBrands = showAllBrands
    ? brands
    : brands.filter(
        (brand, index) =>
          index < SHORT_LIST || selected.brandKeys.includes(brand.key),
      )

  function toggleBrand(key) {
    const brandKeys = selected.brandKeys.includes(key)
      ? selected.brandKeys.filter((item) => item !== key)
      : [...selected.brandKeys, key]
    onChange({ ...selected, brandKeys })
  }

  return (
    <div className="space-y-6">
      {brands.length > 0 && (
        <fieldset>
          <legend className="font-bold">{texts.brand}</legend>
          <div className="mt-2 space-y-0.5">
            {shownBrands.map((brand) => (
              <label key={brand.key} className={CHOICE}>
                <input
                  type="checkbox"
                  checked={selected.brandKeys.includes(brand.key)}
                  onChange={() => toggleBrand(brand.key)}
                  className="size-4 shrink-0 accent-main-ink"
                />
                <bdi lang="ar" className="min-w-0 flex-1">
                  {brand.label}
                </bdi>
                <span className="text-sm text-muted">{brand.count}</span>
              </label>
            ))}
          </div>
          {brands.length > shownBrands.length && (
            <button
              type="button"
              onClick={() => setShowAllBrands(true)}
              className={`${TEXT_BUTTON} mt-1 px-2`}
            >
              {fillIn(texts.allBrands, { count: brands.length })}
            </button>
          )}
        </fieldset>
      )}

      <fieldset>
        <legend className="font-bold">{texts.price}</legend>
        <div className="mt-2 space-y-0.5">
          <label className={CHOICE}>
            <input
              type="radio"
              name="price"
              checked={selected.priceRange === ''}
              onChange={() => onChange({ ...selected, priceRange: '' })}
              className="size-4 shrink-0 accent-main-ink"
            />
            <span className="flex-1">{texts.anyPrice}</span>
          </label>
          {ranges.map((range) => (
            <label key={range.id} className={CHOICE}>
              <input
                type="radio"
                name="price"
                checked={selected.priceRange === range.id}
                onChange={() => onChange({ ...selected, priceRange: range.id })}
                className="size-4 shrink-0 accent-main-ink"
              />
              <span className="flex-1">
                {rangeLabel(range, texts, t.currency)}
              </span>
              <span className="text-sm text-muted">{range.count}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </div>
  )
}

export default CatalogFilters
