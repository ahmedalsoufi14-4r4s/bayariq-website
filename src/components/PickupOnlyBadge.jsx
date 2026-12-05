import { useLanguage } from '../i18n/LanguageContext.js'
import { StoreIcon } from './Icons.jsx'

// "استلام من الفرع فقط" on cartons and packs, which the branches do not deliver (pickupOnly in the
// product files, scripts/sources/stock-report/pickupOnly.js). It informs and is not an action, so it is green on
// its soft tint, never red, with a shop icon so it does not rely on color. className places it.
function PickupOnlyBadge({ className = '' }) {
  const { t } = useLanguage()

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full bg-main-soft px-2 py-0.5 text-xs font-bold text-main-ink ring-1 ring-main-ink/20 ${className}`}
    >
      <StoreIcon className="size-3.5 shrink-0" />
      {t.products.pickupOnly}
    </span>
  )
}

export default PickupOnlyBadge
