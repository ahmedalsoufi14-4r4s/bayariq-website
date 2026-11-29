import { useLanguage } from '../i18n/LanguageContext.js'
import { MinusIcon, PlusIcon } from './Icons.jsx'

// The two looks: filled green on a product card, outlined on the cart page.
const LOOKS = {
  filled: {
    row: 'w-full justify-between rounded-full bg-main text-on-main',
    button: 'hover:bg-main-hover',
  },
  outline: {
    row: 'gap-2',
    button: 'border border-line hover:border-main-ink hover:bg-main-soft',
  },
}

// − quantity +, for a product that is in the cart. Each button is 44px for fingers. Under the
// pointer the plus turns a quarter and the minus half a turn (group/step is a named group, so
// hovering the product card around it does not turn them); while pressed they shrink. The
// number rolls in when it changes (a new key draws it again). In the cart, going below 1 removes
// the product; with a min (the product page), the minus button turns off at the min.
function QuantityStepper({
  product,
  quantity,
  onChange,
  look = 'filled',
  min = 0,
}) {
  const { t } = useLanguage()
  const { row, button } = LOOKS[look]
  const BUTTON = `group/step flex size-11 shrink-0 items-center justify-center rounded-full transition duration-150 ease-out motion-safe:active:enabled:scale-90 disabled:cursor-not-allowed disabled:opacity-40 ${button}`
  const ICON = 'size-4 transition duration-300 ease-out'

  return (
    <div className={`flex items-center ${row}`}>
      <button
        type="button"
        onClick={() => onChange(quantity - 1)}
        disabled={quantity <= min}
        aria-label={`${t.cart.decrease} ${product.name}`}
        className={BUTTON}
      >
        <MinusIcon
          className={`${ICON} motion-safe:group-hover/step:rotate-180`}
        />
      </button>
      <span
        key={quantity}
        className="min-w-6 text-center font-bold motion-safe:animate-roll"
      >
        {quantity}
      </span>
      <button
        type="button"
        onClick={() => onChange(quantity + 1)}
        aria-label={`${t.cart.increase} ${product.name}`}
        className={BUTTON}
      >
        <PlusIcon
          className={`${ICON} motion-safe:group-hover/step:rotate-90`}
        />
      </button>
    </div>
  )
}

export default QuantityStepper
