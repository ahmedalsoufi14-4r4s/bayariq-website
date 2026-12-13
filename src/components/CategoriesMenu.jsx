import { useEffect, useRef, useState } from 'react'
import categories from '../data/categories.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { categoryHash } from '../lib/routes.js'
import { useProducts } from '../products/ProductsContext.js'
import Link from '../router/Link.jsx'
import { ChevronIcon, CloseIcon, CategoryIcon, ReceiptIcon } from './Icons.jsx'
import { ICON_BUTTON } from './styles.js'

// Every category with its icon and its number of products, in a panel that slides in from the
// start side (right in Arabic). The "الأقسام" button in the header and the "Categories" button of
// the phone's bottom bar open it. Like the other dialogs it is a <dialog> opened with
// showModal(): it sits above everything and closes with Escape, its button or the backdrop.
// Above the categories, "طلباتي" (the orders sent from this device): on phones this panel is the
// menu, and the header's own "طلباتي" button shows only from md up.
function CategoriesMenu({ isOpen, onClose }) {
  const { t, localize } = useLanguage()
  const { categoryCounts } = useProducts()
  const dialogRef = useRef(null)
  // The list is only built once the panel has been opened, so the first page load has less to
  // draw. Setting state while drawing is React's way to follow a value from outside (isOpen).
  const [hasOpened, setHasOpened] = useState(false)
  if (isOpen && !hasOpened) setHasOpened(true)

  useEffect(() => {
    const dialog = dialogRef.current
    if (isOpen && !dialog.open) dialog.showModal()
    if (!isOpen && dialog.open) dialog.close()
  }, [isOpen])

  // close() fires the dialog's "close" event, which calls onClose.
  function close() {
    dialogRef.current.close()
  }

  // A click on the dark backdrop lands on the <dialog> itself, not on its content.
  function handleClick(event) {
    if (event.target === dialogRef.current) close()
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={onClose}
      onClick={handleClick}
      aria-labelledby="categories-title"
      className="drawer my-0 ms-0 me-auto h-dvh max-h-none w-full max-w-sm overflow-y-auto bg-surface p-0 text-ink backdrop:bg-black/50 dark:backdrop:bg-black/70"
    >
      <div className="surface-main sticky top-0 z-10 flex items-center justify-between gap-4 px-5 py-4">
        <h2 id="categories-title" className="text-xl font-bold">
          {t.categories.title}
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label={t.categories.close}
          className={`${ICON_BUTTON} -m-2.5 hover:bg-main-hover`}
        >
          <CloseIcon className="size-6 transition duration-300 ease-out motion-safe:group-hover:rotate-90" />
        </button>
      </div>

      {hasOpened && (
        <div className="border-b border-line p-3">
          <Link
            to="#/orders"
            onClick={close}
            className="group flex min-h-14 items-center gap-3 rounded-xl px-3 py-2 transition duration-150 ease-out hover:bg-main-soft motion-safe:active:scale-98"
          >
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-main-soft text-main-ink">
              <ReceiptIcon className="size-6 motion-safe:group-hover:animate-wiggle" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{t.myOrders.title}</span>
              <span className="block text-sm text-muted">
                {t.myOrders.menuHint}
              </span>
            </span>
            <ChevronIcon className="size-5 shrink-0 text-muted transition duration-150 ease-out motion-safe:group-hover:ltr:translate-x-1 motion-safe:group-hover:rtl:-translate-x-1" />
          </Link>
        </div>
      )}
      {hasOpened && (
        <ul className="p-3">
          {categories.map((category) => (
            <li key={category.id}>
              {/* Under the pointer the row lights up, its icon rocks and the arrow nudges on. */}
              <Link
                to={categoryHash(category.id)}
                onClick={close}
                className="group flex min-h-14 items-center gap-3 rounded-xl px-3 py-2 transition duration-150 ease-out hover:bg-main-soft motion-safe:active:scale-98"
              >
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-main-soft text-main-ink">
                  <CategoryIcon
                    name={category.icon}
                    className="size-6 motion-safe:group-hover:animate-wiggle"
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">
                    {localize(category, 'name')}
                  </span>
                  {categoryCounts[category.id] > 0 && (
                    <span className="block text-sm text-muted">
                      {categoryCounts[category.id]} {t.categories.products}
                    </span>
                  )}
                </span>
                <ChevronIcon className="size-5 shrink-0 text-muted transition duration-150 ease-out motion-safe:group-hover:ltr:translate-x-1 motion-safe:group-hover:rtl:-translate-x-1" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </dialog>
  )
}

export default CategoriesMenu
