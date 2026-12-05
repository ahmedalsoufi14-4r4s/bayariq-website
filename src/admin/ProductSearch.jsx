import { useMemo, useState } from 'react'
import { CheckIcon, CloseIcon } from '../components/Icons.jsx'
import ProductImage from '../components/ProductImage.jsx'
import { useLanguage } from '../i18n/LanguageContext.js'
import {
  MIN_LETTERS,
  suggestProducts,
  toWesternDigits,
} from '../lib/pickerSearch.js'
import { formatPrice } from '../lib/price.js'
import { isShownIn } from '../lib/productReview.js'
import { fillIn } from '../lib/text.js'
import { INPUT } from './fields.js'

const MAX_RESULTS = 8

// One big switch: shown to customers or hidden. It has an icon and a word, so colour never
// carries the meaning alone, and it is 44 px tall.
function VisibilitySwitch({ isShown, isBusy, label, onChange }) {
  const { t } = useLanguage()
  const texts = t.admin.products.switch
  const Icon = isShown ? CheckIcon : CloseIcon
  return (
    <button
      type="button"
      role="switch"
      aria-checked={isShown}
      aria-label={label}
      disabled={isBusy}
      onClick={onChange}
      className={`inline-flex min-h-11 min-w-28 shrink-0 items-center justify-center gap-2 rounded-full border px-4 font-bold transition duration-150 ease-out motion-safe:active:not-disabled:scale-95 disabled:opacity-60 ${
        isShown
          ? 'border-main-ink bg-main text-on-main'
          : 'border-line bg-canvas text-muted hover:bg-main-soft'
      }`}
    >
      <Icon className="size-5" />
      {isShown ? texts.shown : texts.hidden}
    </button>
  )
}

// The panel's product search for hiding and showing: one box that suggests from the second letter
// (the shop's Arabic-tolerant search, or the product's number), and for each product its photo,
// its name, and a big switch for each branch that sells it with that branch's price. A manager
// has one switch (their branch), an owner one per branch.
//   candidates: the products to search (every product the staff may hide)
//   branches:   the branches this login may change, from store.json
//   hidden:     { 'kilo-14': ['code'] }
//   busyKey:    `${code}:${branchId}` of the switch being saved
function ProductSearch({ candidates, branches, hidden, busyKey, onChange }) {
  const { t, localize } = useLanguage()
  const texts = t.admin.products
  const [query, setQuery] = useState('')
  const isOwner = branches.length > 1

  const { products, total } = useMemo(
    () => suggestProducts(candidates, query, MAX_RESULTS),
    [candidates, query],
  )
  const isSearching = toWesternDigits(query).trim().length >= MIN_LETTERS
  const branchName = (branch) => localize(branch, 'district')

  return (
    <div className="space-y-3">
      <div>
        <label htmlFor="products-search" className="font-bold">
          {texts.search.label}
        </label>
        <input
          id="products-search"
          type="search"
          inputMode="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={texts.search.placeholder}
          autoComplete="off"
          aria-describedby="products-search-hint"
          className={`${INPUT} text-lg`}
        />
        <p
          id="products-search-hint"
          role="status"
          className="mt-2 text-sm text-muted"
        >
          {!isSearching
            ? texts.search.typeToSearch
            : total === 0
              ? isOwner
                ? texts.search.noneOwner
                : texts.search.none
              : total > products.length
                ? fillIn(texts.search.more, {
                    shown: products.length,
                    count: total,
                  })
                : ''}
        </p>
      </div>

      {products.length > 0 && (
        <ul aria-label={texts.search.results} className="space-y-3">
          {products.map((product) => (
            <li
              key={product.id}
              className="space-y-3 rounded-2xl border border-line bg-surface p-3 shadow-sm"
            >
              <div className="flex items-center gap-3">
                <ProductImage
                  product={product}
                  small
                  className="size-14 shrink-0 rounded-lg"
                />
                <div className="min-w-0 flex-1">
                  <p className="font-bold">
                    <bdi>{product.name}</bdi>
                  </p>
                  {product.pickupOnly && (
                    <p className="text-sm text-muted">{texts.row.pickupOnly}</p>
                  )}
                </div>
              </div>
              <ul className="divide-y divide-line">
                {branches
                  .filter((branch) => product.prices[branch.id] !== undefined)
                  .map((branch) => {
                    const isShown = isShownIn(hidden, branch.id, product.id)
                    const price = formatPrice(
                      product.prices[branch.id],
                      t.currency,
                    )
                    const state = isShown
                      ? texts.switch.shown
                      : texts.switch.hidden
                    return (
                      <li
                        key={branch.id}
                        className="flex items-center justify-between gap-3 py-2"
                      >
                        <span className="min-w-0 text-sm">
                          {fillIn(
                            isOwner
                              ? texts.row.branchPrice
                              : texts.row.ownBranch,
                            { branch: branchName(branch), price },
                          )}
                        </span>
                        <VisibilitySwitch
                          isShown={isShown}
                          isBusy={busyKey === `${product.id}:${branch.id}`}
                          label={fillIn(
                            isOwner
                              ? texts.switch.label
                              : texts.switch.ownLabel,
                            {
                              name: product.name,
                              branch: branchName(branch),
                              state,
                            },
                          )}
                          onChange={() =>
                            onChange(product, branch, isShown /* hide it */)
                          }
                        />
                      </li>
                    )
                  })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default ProductSearch
