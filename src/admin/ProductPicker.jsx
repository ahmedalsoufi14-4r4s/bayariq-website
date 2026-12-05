import { useEffect, useMemo, useRef, useState } from 'react'
import {
  CheckIcon,
  ChevronDownIcon,
  CloseIcon,
  PlusIcon,
} from '../components/Icons.jsx'
import ProductImage from '../components/ProductImage.jsx'
import { BUTTON_OUTLINE } from '../components/styles.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { moveItem } from '../lib/offerSettings.js'
import {
  MIN_LETTERS,
  suggestProducts,
  toWesternDigits,
} from '../lib/pickerSearch.js'
import { formatPrice } from '../lib/price.js'
import { fillIn } from '../lib/text.js'
import { INPUT } from './fields.js'
import MessageArea from './MessageArea.jsx'

// The price a product shows in the picker: its price in the one branch that counts, or "from" the
// lowest when several branches count and they charge different prices.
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

// Chooses products and puts them in order, the way a phone app would: one search box that suggests
// products from the second letter (by name, in any Arabic spelling, or by the product's number),
// each suggestion with its photo, name and price and a clear "+"; tapping it adds the product and
// says so. The chosen products are big cards, each with Up, Down and Delete buttons, and a delete
// can be undone.
//   candidates:     the products that may be chosen here (the parent leaves out what the branch
//                   does not sell, and for featured products what is pickup only)
//   codes, onChange: the chosen products' POS codes in order, and how to change the list
//   max:            how many may be chosen
//   priceBranchIds: the branches whose price is shown
//   catalog:        useCatalog()
function ProductPicker({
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
  const [message, setMessage] = useState(null)
  const inputRef = useRef(null)
  // After a move the button that was pressed is found again by its id, so the keyboard stays on it.
  const focusId = useRef(null)

  const { products: suggestions, total } = useMemo(
    () => suggestProducts(candidates, query),
    [candidates, query],
  )
  const isSearching = toWesternDigits(query).trim().length >= MIN_LETTERS
  const isFull = codes.length >= max

  useEffect(() => {
    if (focusId.current === null) return
    const wanted = document.getElementById(focusId.current)
    const other = document.getElementById(
      focusId.current.replace(/-(up|down)-/, (_, way) =>
        way === 'up' ? '-down-' : '-up-',
      ),
    )
    ;(wanted?.disabled ? other : wanted)?.focus()
    focusId.current = null
  }, [codes])

  function add(product) {
    onChange([...codes, product.id])
    setQuery('')
    setMessage({
      tone: 'done',
      text: fillIn(texts.added, { name: product.name }),
    })
    // Back in the box, so the next product can be typed at once.
    inputRef.current?.focus()
  }

  function remove(index) {
    const code = codes[index]
    const name = catalog.byCode.get(code)?.name ?? code
    const previous = codes
    onChange(codes.filter((_, position) => position !== index))
    setMessage({
      tone: 'done',
      text: fillIn(texts.removed, { name }),
      action: {
        label: texts.undo,
        // Any other change replaces this message, so the list is still the one it was before.
        onClick: () => {
          onChange(previous)
          setMessage({ tone: 'done', text: fillIn(texts.restored, { name }) })
        },
      },
    })
  }

  function move(index, direction) {
    const code = codes[index]
    focusId.current = `${idPrefix}-${direction < 0 ? 'up' : 'down'}-${code}`
    onChange(moveItem(codes, index, direction))
    setMessage(null)
  }

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor={`${idPrefix}-search`} className="font-bold">
          {texts.label}
        </label>
        {catalog.status === 'loading' && (
          <p className="mt-2 text-muted">{texts.loading}</p>
        )}
        {catalog.status === 'failed' && (
          <div role="alert" className="mt-2 flex flex-wrap items-center gap-3">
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
              ref={inputRef}
              id={`${idPrefix}-search`}
              type="search"
              inputMode="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={texts.placeholder}
              autoComplete="off"
              disabled={isFull}
              aria-describedby={`${idPrefix}-search-hint`}
              className={`${INPUT} text-lg`}
            />
            <p
              id={`${idPrefix}-search-hint`}
              role="status"
              className="mt-2 text-sm text-muted"
            >
              {isFull
                ? fillIn(texts.limit, { count: max })
                : !isSearching
                  ? texts.typeToSearch
                  : total === 0
                    ? texts.none
                    : total > suggestions.length
                      ? fillIn(texts.more, {
                          shown: suggestions.length,
                          count: total,
                        })
                      : ''}
            </p>
            {suggestions.length > 0 && !isFull && (
              <ul
                aria-label={texts.suggestions}
                className="mt-2 divide-y divide-line rounded-2xl border border-line bg-surface"
              >
                {suggestions.map((product) => {
                  const isChosen = codes.includes(product.id)
                  return (
                    <li key={product.id}>
                      <button
                        type="button"
                        onClick={() => add(product)}
                        disabled={isChosen}
                        aria-label={
                          isChosen
                            ? fillIn(texts.alreadyAdded, { name: product.name })
                            : fillIn(texts.addLabel, { name: product.name })
                        }
                        className="flex min-h-16 w-full items-center gap-3 px-3 py-2 text-start transition duration-150 ease-out hover:not-disabled:bg-main-soft disabled:opacity-60 motion-safe:active:not-disabled:scale-99"
                      >
                        <ProductImage
                          product={product}
                          small
                          className="size-12 shrink-0 rounded-lg"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block font-bold">
                            <bdi>{product.name}</bdi>
                          </span>
                          <span className="block text-sm text-muted">
                            {priceText(product, priceBranchIds, t)}
                            {product.pickupOnly && ` · ${texts.pickupOnly}`}
                          </span>
                        </span>
                        {isChosen ? (
                          <span className="flex shrink-0 items-center gap-1 text-sm font-bold text-main-ink">
                            <CheckIcon className="size-5" />
                            {texts.alreadyShort}
                          </span>
                        ) : (
                          <span
                            aria-hidden="true"
                            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-main text-on-main shadow-sm"
                          >
                            <PlusIcon className="size-6" />
                          </span>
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

      <MessageArea message={message} />

      <div>
        <h3 className="font-bold">
          {fillIn(texts.chosenTitle, { count: codes.length, max })}
        </h3>
        {codes.length === 0 ? (
          <p className="mt-2 rounded-2xl border border-dashed border-line p-4 text-muted">
            {texts.chosenEmpty}
          </p>
        ) : (
          <ol aria-label={texts.listLabel} className="mt-2 space-y-3">
            {codes.map((code, index) => {
              const product = catalog.byCode.get(code)
              const name = product?.name ?? code
              return (
                <li
                  key={code}
                  className="space-y-3 rounded-2xl border border-line bg-surface p-3 shadow-sm"
                >
                  <div className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="flex size-8 shrink-0 items-center justify-center rounded-full bg-main-soft text-sm font-bold text-main-ink"
                    >
                      {index + 1}
                    </span>
                    <ProductImage
                      product={product ?? { name, image: null }}
                      small
                      className="size-14 shrink-0 rounded-lg"
                    />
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
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      id={`${idPrefix}-up-${code}`}
                      onClick={() => move(index, -1)}
                      disabled={index === 0}
                      aria-label={fillIn(texts.moveUp, { name })}
                      className={`${BUTTON_OUTLINE} min-h-11 px-2`}
                    >
                      <ChevronDownIcon className="size-5 rotate-180" />
                      {texts.up}
                    </button>
                    <button
                      type="button"
                      id={`${idPrefix}-down-${code}`}
                      onClick={() => move(index, 1)}
                      disabled={index === codes.length - 1}
                      aria-label={fillIn(texts.moveDown, { name })}
                      className={`${BUTTON_OUTLINE} min-h-11 px-2`}
                    >
                      <ChevronDownIcon className="size-5" />
                      {texts.down}
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(index)}
                      aria-label={fillIn(texts.remove, { name })}
                      className={`${BUTTON_OUTLINE} min-h-11 px-2`}
                    >
                      <CloseIcon className="size-5" />
                      {texts.delete}
                    </button>
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </div>
    </div>
  )
}

export default ProductPicker
