import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { useLanguage } from '../i18n/LanguageContext.js'
import { ChevronIcon } from './Icons.jsx'
import ProductCard from './ProductCard.jsx'

// A round arrow button at one end of the row, over the pictures of the cards. Only from md up:
// phones swipe. White with a green arrow (red stays for what must be clicked); it lifts under the
// pointer and its arrow nudges the way it scrolls. At the end of the row it is hidden and leaves
// the Tab order (invisible). Only the opacity is animated: visibility changes at once, so the
// other arrow can take the keyboard focus right away (see useLayoutEffect below).
const ARROW =
  'group absolute top-20 z-10 hidden size-11 items-center justify-center rounded-full bg-surface text-main-ink shadow-md ring-1 ring-line transition-[opacity,translate,box-shadow] duration-200 ease-out hover:shadow-lg motion-safe:hover:-translate-y-0.5 motion-safe:active:scale-90 md:flex'

function prefersReducedMotion() {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

// Product cards side by side in one row that scrolls sideways, like the shelves of a
// supermarket app. snap- makes the scrolling stop with a card at the start edge, and the
// scrollbar is hidden (scrollbar-none in index.css): fingers swipe, and from md up two arrows
// scroll it. The padding leaves room for a card to lift under the pointer.
function ProductRow({ products, label }) {
  const { t } = useLanguage()
  const listId = useId()
  const listRef = useRef(null)
  const previousRef = useRef(null)
  const nextRef = useRef(null)
  // Whether the first and the last card are on screen: then that arrow has nothing to do.
  const [ends, setEnds] = useState({ atStart: true, atEnd: false })

  // An IntersectionObserver watches the first and the last card inside the row (root), so no
  // code runs on every scroll. A card counts as on screen when nearly all of it shows.
  useEffect(() => {
    const list = listRef.current
    const first = list.firstElementChild
    const last = list.lastElementChild
    if (!first) return
    const observer = new IntersectionObserver(
      (entries) => {
        setEnds((current) => {
          const next = { ...current }
          for (const entry of entries) {
            const isShown = entry.intersectionRatio >= 0.9
            if (entry.target === first) next.atStart = isShown
            if (entry.target === last) next.atEnd = isShown
          }
          return next
        })
      },
      { root: list, threshold: [0, 0.9, 1] },
    )
    observer.observe(first)
    observer.observe(last)
    return () => observer.disconnect()
  }, [products])

  // An arrow that hides while it has the keyboard focus hands the focus to the other one, so
  // keyboard users are not sent back to the top of the page. useLayoutEffect runs before the
  // browser notices that the arrow is hidden.
  useLayoutEffect(() => {
    const focused = document.activeElement
    if (ends.atEnd && focused === nextRef.current && !ends.atStart) {
      previousRef.current.focus()
    }
    if (ends.atStart && focused === previousRef.current && !ends.atEnd) {
      nextRef.current.focus()
    }
  }, [ends])

  // direction: 1 toward the end of the row, -1 back to its start. In Arabic (right to left) the
  // end is on the left, where scrollLeft goes below 0, so the step changes sign. One step is
  // most of the visible width; the snap then lines up the next card.
  function scrollRow(direction) {
    const list = listRef.current
    const isRightToLeft = getComputedStyle(list).direction === 'rtl'
    const step = list.clientWidth * 0.8 * direction * (isRightToLeft ? -1 : 1)
    list.scrollBy({
      left: step,
      behavior: prefersReducedMotion() ? 'auto' : 'smooth',
    })
  }

  const hidden = 'invisible opacity-0'
  return (
    <div className="relative">
      <ul
        ref={listRef}
        id={listId}
        aria-label={label}
        className="scrollbar-none -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pt-2 pb-4"
      >
        {products.map((product) => (
          <li key={product.id} className="w-40 shrink-0 snap-start sm:w-48">
            <ProductCard product={product} />
          </li>
        ))}
      </ul>
      {/* The chevron points to the end side (it turns around in Arabic); the previous arrow
          turns it back. */}
      <button
        ref={previousRef}
        type="button"
        onClick={() => scrollRow(-1)}
        aria-label={`${t.home.previous}: ${label}`}
        aria-controls={listId}
        className={`${ARROW} -start-3 ${ends.atStart ? hidden : ''}`}
      >
        <ChevronIcon className="size-5 rotate-180 transition duration-150 ease-out motion-safe:group-hover:ltr:-translate-x-0.5 motion-safe:group-hover:rtl:translate-x-0.5" />
      </button>
      <button
        ref={nextRef}
        type="button"
        onClick={() => scrollRow(1)}
        aria-label={`${t.home.next}: ${label}`}
        aria-controls={listId}
        className={`${ARROW} -end-3 ${ends.atEnd ? hidden : ''}`}
      >
        <ChevronIcon className="size-5 transition duration-150 ease-out motion-safe:group-hover:ltr:translate-x-0.5 motion-safe:group-hover:rtl:-translate-x-0.5" />
      </button>
    </div>
  )
}

export default ProductRow
