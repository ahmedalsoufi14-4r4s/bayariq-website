import { useLayoutEffect, useRef } from 'react'
import { useLanguage } from '../i18n/LanguageContext.js'
import { SORTS } from '../lib/catalog.js'

// Puts the pill exactly over a button. offsetLeft, offsetTop, offsetWidth and offsetHeight
// give the button's place and size inside the row (the row is "relative").
function placePill(pill, button) {
  pill.style.width = `${button.offsetWidth}px`
  pill.style.height = `${button.offsetHeight}px`
  pill.style.translate = `${button.offsetLeft}px ${button.offsetTop}px`
}

// How a list is sorted: featured first, lowest price, highest price, or by name.
// The active one is red (the accent): a red pill slides behind the buttons to it, and the button
// itself turns red a moment later (delay-150), once the pill has arrived, so it is red even if the
// pill could not be placed. aria-pressed tells screen readers which one is active. On phones the
// row scrolls sideways when it does not fit.
function SortTabs({ selected, onSelect }) {
  const { t } = useLanguage()
  const rowRef = useRef(null)
  const pillRef = useRef(null)

  // Runs after each new choice, before the browser paints. The pill's style is written
  // directly, so React does not have to draw the row again.
  useLayoutEffect(() => {
    const row = rowRef.current
    const pill = pillRef.current
    function place() {
      placePill(pill, row.querySelector('[aria-pressed="true"]'))
    }
    place()
    // The very first time, the pill shows up in place instead of sliding in: reading its size
    // makes the browser apply the place first, and only then data-ready turns the slide on.
    if (!pill.dataset.ready) {
      pill.getBoundingClientRect()
      pill.dataset.ready = 'true'
    }
    // The buttons change size when the web font arrives or the language changes, which can
    // move the chosen one. A ResizeObserver says when that happens, and the pill follows.
    const observer = new ResizeObserver(place)
    for (const button of row.querySelectorAll('button'))
      observer.observe(button)
    return () => observer.disconnect()
  }, [selected])

  return (
    <div
      ref={rowRef}
      role="group"
      aria-label={t.filters.sortLabel}
      className="relative flex gap-2 overflow-x-auto pb-1"
    >
      {/* left-0, not start-0: offsetLeft is always measured from the left, in both languages. */}
      <span
        ref={pillRef}
        aria-hidden="true"
        className="absolute top-0 left-0 rounded-full bg-accent shadow-sm shadow-main/20 ease-out motion-safe:data-ready:transition-[translate,width,height] motion-safe:data-ready:duration-300"
      />
      {SORTS.map((sort) => {
        const isSelected = sort === selected
        const colors = isSelected
          ? 'border-accent bg-accent text-on-accent motion-safe:delay-150'
          : 'border-line bg-transparent hover:border-main-ink'
        return (
          <button
            key={sort}
            type="button"
            aria-pressed={isSelected}
            onClick={() => onSelect(sort)}
            className={`relative min-h-11 shrink-0 rounded-full border px-4 text-sm transition duration-150 ease-out motion-safe:active:scale-97 ${colors}`}
          >
            {t.filters.sorts[sort]}
          </button>
        )
      })}
    </div>
  )
}

export default SortTabs
