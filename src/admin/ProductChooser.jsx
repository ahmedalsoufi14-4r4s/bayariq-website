import { useMemo, useState } from 'react'
import { ChevronDownIcon, CloseIcon, PlusIcon } from '../components/Icons.jsx'
import { BUTTON_OUTLINE, ICON_BUTTON } from '../components/styles.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { moveItem } from '../lib/offerSettings.js'
import { formatPrice } from '../lib/price.js'
import { filterProducts } from '../lib/productSearch.js'
import { fillIn } from '../lib/text.js'
import { INPUT } from './fields.js'

// How many search results show at once: enough to find a product, short enough to scroll.
const RESULTS_SHOWN = 12

// The price a product shows in the picker: its price in the one branch that counts, or "from"
// the lowest when several branches count and they charge different prices.
function priceText(product, branchIds, t) {
  const prices = branchIds
    .map((id) => product.prices?.[id])
    .filter((price) => price !== undefined)
  if (prices.length === 0) return ''
  const lowest = Math.min(...prices)
  const text = formatPrice(lowest, t.currency)
  return prices.some((price) => price !== lowest)
    ? fillIn(t.admin.picker.priceFrom, { price: text })
    : text
}

// Chooses products by their POS code and puts them in order: a search box over `candidates` (the
// products that may be chosen here), then the chosen list with arrows to move each one and a
// button to remove it. The parent keeps the list of codes (`codes`, `onChange`) and its limit
// (`max`). priceBranchIds are the branches whose prices the picker shows. catalog is useCatalog().
function ProductChooser({
  idPrefix,
  catalog,
  candidates,
  codes,
  onChange,
  max,
  priceBranchIds,
}) {
  const { t } = useLanguage()
  const texts = t.admin.picker
  const [query, setQuery] = useState('')
  const found = useMemo(
    () => (query.trim() === '' ? [] : filterProducts(candidates, query)),
    [candidates, query],
  )
  const isFull = codes.length >= max

  function add(code) {
    onChange([...codes, code])
  }

  function remove(index) {
    onChange(codes.filter((_, position) => position !== index))
  }

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor={`${idPrefix}-search`} className="text-sm font-bold">
          {texts.label}
        </label>
        {catalog.status === 'loading' && (
          <p className="mt-1 text-muted">{texts.loading}</p>
        )}
        {catalog.status === 'failed' && (
          <div role="alert" className="mt-1 flex flex-wrap items-center gap-3">
            <p>{texts.loadFailed}</p>
            <button
              type="button"
              onClick={catalog.retry}
              className={`${BUTTON_OUTLINE} min-h-11 px-4`}
            >
              {texts.retry}
            </button>
          </div>
        )}
        {catalog.status === 'ready' && (
          <>
            <input
              id={`${idPrefix}-search`}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={texts.placeholder}
              autoComplete="off"
              className={INPUT}
            />
            {isFull && (
              <p className="mt-2 text-sm font-bold">
                {fillIn(texts.limit, { count: max })}
              </p>
            )}
            <p className="mt-2 text-sm text-muted" role="status">
              {query.trim() === ''
                ? texts.typeToSearch
                : found.length === 0
                  ? texts.none
                  : fillIn(texts.found, {
                      count: found.length,
                      shown: Math.min(found.length, RESULTS_SHOWN),
                    })}
            </p>
            {found.length > 0 && (
              <ul className="mt-2 divide-y divide-line rounded-xl border border-line">
                {found.slice(0, RESULTS_SHOWN).map((product) => {
                  const isChosen = codes.includes(product.id)
                  return (
                    <li
                      key={product.id}
                      className="flex items-center gap-3 px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-bold">
                          <bdi>{product.name}</bdi>
                        </p>
                        <p className="text-sm text-muted">
                          {priceText(product, priceBranchIds, t)}
                          {product.pickupOnly && ` · ${texts.pickupOnly}`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => add(product.id)}
                        disabled={isChosen || isFull}
                        aria-label={fillIn(texts.addLabel, {
                          name: product.name,
                        })}
                        className={`${BUTTON_OUTLINE} min-h-11 shrink-0 px-4`}
                      >
                        {isChosen ? (
                          texts.chosen
                        ) : (
                          <>
                            <PlusIcon className="size-4" />
                            {texts.add}
                          </>
                        )}
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}
          </>
        )}
      </div>

      {codes.length > 0 && (
        <ol
          aria-label={texts.listLabel}
          className="divide-y divide-line rounded-xl border border-line"
        >
          {codes.map((code, index) => {
            const product = catalog.byCode.get(code)
            const name = product?.name ?? code
            return (
              <li key={code} className="flex items-center gap-2 px-3 py-2">
                <span className="w-6 shrink-0 text-center text-sm text-muted">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">
                    <bdi>{name}</bdi>
                  </p>
                  <p className="text-sm text-muted">
                    {product
                      ? priceText(product, priceBranchIds, t)
                      : texts.unknown}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onChange(moveItem(codes, index, -1))}
                  disabled={index === 0}
                  aria-label={fillIn(texts.moveUp, { name })}
                  className={`${ICON_BUTTON} hover:not-disabled:bg-main-soft disabled:opacity-40`}
                >
                  <ChevronDownIcon className="size-5 rotate-180" />
                </button>
                <button
                  type="button"
                  onClick={() => onChange(moveItem(codes, index, 1))}
                  disabled={index === codes.length - 1}
                  aria-label={fillIn(texts.moveDown, { name })}
                  className={`${ICON_BUTTON} hover:not-disabled:bg-main-soft disabled:opacity-40`}
                >
                  <ChevronDownIcon className="size-5" />
                </button>
                <button
                  type="button"
                  onClick={() => remove(index)}
                  aria-label={fillIn(texts.remove, { name })}
                  className={`${ICON_BUTTON} hover:bg-main-soft`}
                >
                  <CloseIcon className="size-5" />
                </button>
              </li>
            )
          })}
        </ol>
      )}
    </div>
  )
}

export default ProductChooser
