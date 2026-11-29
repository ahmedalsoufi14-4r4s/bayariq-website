import { useMemo, useRef, useState } from 'react'
import categories from '../data/categories.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { formatPrice } from '../lib/price.js'
import { filterCategories, filterProducts } from '../lib/productSearch.js'
import { categoryHash, productHash, searchHash } from '../lib/routes.js'
import { fillIn } from '../lib/text.js'
import { useProducts } from '../products/ProductsContext.js'
import { useRouter } from '../router/RouterContext.js'
import { CategoryIcon, CloseIcon, SearchIcon } from './Icons.jsx'
import ProductImage from './ProductImage.jsx'
import ProductName from './ProductName.jsx'
import { ICON_BUTTON } from './styles.js'

// How many categories and products the list suggests.
const MAX_CATEGORIES = 2
const MAX_PRODUCTS = 6

// A row of the list: it lights up under the pointer and when the arrow keys reach it
// (aria-selected), and shrinks a little while pressed.
const OPTION =
  'flex min-h-14 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 transition duration-150 ease-out hover:bg-main-soft aria-selected:bg-main-soft motion-safe:active:scale-98'

// The suggestions for a search: matching categories, matching products, and a last row that
// opens every result. Each has the address it opens and an id for aria-activedescendant.
function getOptions(query, products) {
  if (query === '') return []
  return [
    ...filterCategories(categories, query)
      .slice(0, MAX_CATEGORIES)
      .map((category) => ({
        type: 'category',
        id: `suggestion-category-${category.id}`,
        href: categoryHash(category.id),
        category,
      })),
    ...filterProducts(products, query)
      .slice(0, MAX_PRODUCTS)
      .map((product) => ({
        type: 'product',
        id: `suggestion-product-${product.id}`,
        href: productHash(product),
        product,
      })),
    { type: 'all', id: 'suggestion-all', href: searchHash(query) },
  ]
}

// The big search bar of the header. While the visitor types, a list under it suggests products
// (with their photo or picture, name and price) and categories. It follows the "combobox" pattern
// for screen readers: the arrow keys move through the list while focus stays in the box, Enter
// opens the chosen row (or the search page), and Escape closes the list.
// The first letter typed starts loading every category (one after another); the list shows what
// has loaded so far and grows as the rest arrives.
function SearchBox({ className = '' }) {
  const { t, localize } = useLanguage()
  const { route, navigate } = useRouter()
  const { products, isComplete, loadAll } = useProducts()
  // On the search page the box shows its words, and it empties when the visitor leaves.
  const pageText = route.name === 'search' ? (route.query.q ?? '') : ''
  const [text, setText] = useState(pageText)
  const [shownPageText, setShownPageText] = useState(pageText)
  const [isOpen, setIsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const inputRef = useRef(null)
  const isLoadingAll = useRef(false)

  // Setting state while drawing is React's way to follow a value that comes from outside
  // (here the address), without an extra effect.
  if (pageText !== shownPageText) {
    setShownPageText(pageText)
    setText(pageText)
  }

  const query = text.trim()
  // useMemo keeps the list until the text or the products change, so a cart change elsewhere
  // in the header does not search the thousands of products again.
  const options = useMemo(() => getOptions(query, products), [query, products])
  const showList = isOpen && options.length > 0
  const activeOption = showList ? options[activeIndex] : undefined
  const productCount = options.filter(({ type }) => type === 'product').length

  function loadEveryCategory() {
    if (isLoadingAll.current) return
    isLoadingAll.current = true
    // When it fails (offline), the next letter typed tries again.
    loadAll().catch(() => {
      isLoadingAll.current = false
    })
  }

  function handleChange(event) {
    setText(event.target.value)
    setIsOpen(true)
    setActiveIndex(-1)
    if (event.target.value.trim() !== '') loadEveryCategory()
  }

  function choose(option) {
    setIsOpen(false)
    setActiveIndex(-1)
    // The search page shows the words in the box; a product or a category starts it empty.
    if (option.type !== 'all') setText('')
    navigate(option.href)
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (activeOption) choose(activeOption)
    else if (query !== '') choose({ type: 'all', href: searchHash(query) })
  }

  function handleKeyDown(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (options.length === 0) return
      event.preventDefault()
      setIsOpen(true)
      const step = event.key === 'ArrowDown' ? 1 : -1
      // From the last row down goes back to the first, and from the first up to the last.
      setActiveIndex((current) => {
        if (current === -1) return step === 1 ? 0 : options.length - 1
        return (current + step + options.length) % options.length
      })
    } else if (event.key === 'Escape' && showList) {
      // The first Escape closes the list; the browser's own Escape would empty the box.
      event.preventDefault()
      setIsOpen(false)
      setActiveIndex(-1)
    }
  }

  // The list closes when focus leaves the search (relatedTarget is where it goes).
  function handleBlur(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) setIsOpen(false)
  }

  // The clear button disappears with the text, so focus goes back to the box.
  function clear() {
    setText('')
    setActiveIndex(-1)
    inputRef.current.focus()
  }

  return (
    <form
      role="search"
      data-tour="search"
      onSubmit={handleSubmit}
      onBlur={handleBlur}
      className={`relative ${className}`}
    >
      <label htmlFor="site-search" className="sr-only">
        {t.search.label}
      </label>
      {/* On focus a soft white ring fades in around the white box. peer marks the input, so
          the icon after it can react to its focus (peer-focus:). */}
      <input
        ref={inputRef}
        id="site-search"
        type="search"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls="search-suggestions"
        aria-activedescendant={activeOption?.id}
        autoComplete="off"
        enterKeyHint="search"
        value={text}
        onChange={handleChange}
        onFocus={() => setIsOpen(true)}
        onKeyDown={handleKeyDown}
        placeholder={t.search.placeholder}
        className="peer min-h-11 w-full rounded-full border border-transparent bg-surface py-2.5 ps-11 pe-12 text-ink shadow-sm transition duration-200 ease-out hover:border-line focus:ring-4 focus:ring-on-main/40"
      />
      <SearchIcon className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-muted transition duration-200 ease-out peer-focus:text-main-ink motion-safe:peer-focus:scale-110" />
      {/* inset-y-0 and my-auto center the button without translate, which animate-appear uses. */}
      {text !== '' && (
        <button
          type="button"
          onClick={clear}
          aria-label={t.search.clear}
          className={`${ICON_BUTTON} absolute inset-y-0 end-0 my-auto text-muted hover:bg-main-soft hover:text-ink motion-safe:animate-appear`}
        >
          <CloseIcon className="size-5 transition duration-300 ease-out motion-safe:group-hover:rotate-90" />
        </button>
      )}

      {/* Screen readers hear how many products were suggested after each letter. */}
      <p role="status" className="sr-only">
        {showList && fillIn(t.search.count, { count: productCount })}
      </p>

      {/* onMouseDown preventDefault keeps focus in the box while a row is clicked, so the list
          does not close before the click arrives. The rows are not focusable themselves: the
          arrow keys move aria-activedescendant instead. */}
      {showList && (
        <ul
          id="search-suggestions"
          role="listbox"
          aria-label={t.search.suggestions}
          onMouseDown={(event) => event.preventDefault()}
          className="absolute inset-x-0 top-full z-40 mt-2 max-h-[min(70dvh,30rem)] overflow-y-auto overscroll-contain rounded-2xl bg-surface p-2 text-ink shadow-xl ring-1 ring-line motion-safe:animate-appear"
        >
          {options.map((option, index) => (
            <li
              key={option.id}
              id={option.id}
              role="option"
              aria-selected={index === activeIndex}
              onClick={() => choose(option)}
              className={OPTION}
            >
              {option.type === 'category' && (
                <>
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-main-soft text-main-ink">
                    <CategoryIcon
                      name={option.category.icon}
                      className="size-6"
                    />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm text-muted">
                      {t.search.category}
                    </span>
                    <span className="block font-bold">
                      {localize(option.category, 'name')}
                    </span>
                  </span>
                </>
              )}
              {option.type === 'product' && (
                <>
                  <ProductImage
                    product={option.product}
                    className="size-11 shrink-0 rounded-xl ring-1 ring-line"
                    small
                  />
                  <span className="line-clamp-2 min-w-0 flex-1 text-sm">
                    <ProductName product={option.product} />
                  </span>
                  <span className="shrink-0 text-sm font-bold text-main-ink">
                    {option.product.price === null
                      ? t.products.priceOnRequest
                      : formatPrice(option.product.price, t.currency)}
                  </span>
                </>
              )}
              {option.type === 'all' && (
                <>
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-main-soft text-main-ink">
                    <SearchIcon className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1 font-bold text-main-ink">
                    {fillIn(t.search.all, { query })}
                  </span>
                </>
              )}
            </li>
          ))}
          {!isComplete && (
            <li role="presentation" className="px-3 py-2 text-sm text-muted">
              {t.search.searching}
            </li>
          )}
        </ul>
      )}
    </form>
  )
}

export default SearchBox
