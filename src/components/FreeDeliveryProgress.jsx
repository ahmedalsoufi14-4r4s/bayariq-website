import { useLanguage } from '../i18n/LanguageContext.js'
import { getFreeDeliveryProgress } from '../lib/delivery.js'
import { formatPrice } from '../lib/price.js'
import { fillIn } from '../lib/text.js'
import { useDelivery } from '../settings/SettingsContext.js'
import { CheckIcon, TruckIcon } from './Icons.jsx'

// "باقي 35 ر.س للتوصيل المجاني" with a bar that fills up as the cart grows. The bar grows with
// scale (from the start side), which phones animate smoothly, and jumps with less motion.
function FreeDeliveryProgress({ total }) {
  const { t } = useLanguage()
  const delivery = useDelivery()
  const { missing, ratio, isFree } = getFreeDeliveryProgress(total, delivery)

  return (
    <div>
      <p className="flex items-center gap-2 text-sm font-bold">
        {isFree ? (
          <CheckIcon className="size-5 shrink-0 text-main-ink" />
        ) : (
          <TruckIcon className="size-5 shrink-0 text-main-ink" />
        )}
        {isFree
          ? t.cart.freeDelivery
          : fillIn(t.cart.untilFree, {
              missing: formatPrice(missing, t.currency),
            })}
      </p>
      <div
        role="progressbar"
        aria-label={t.cart.freeDeliveryProgress}
        aria-valuemin={0}
        aria-valuemax={delivery.freeFrom}
        aria-valuenow={Math.min(total, delivery.freeFrom)}
        className="mt-2 h-2.5 overflow-hidden rounded-full bg-main-soft"
      >
        <div
          style={{ scale: `${ratio} 1` }}
          className="h-full rounded-full bg-main-ink ease-out ltr:origin-left rtl:origin-right motion-safe:transition-[scale] motion-safe:duration-500"
        />
      </div>
    </div>
  )
}

export default FreeDeliveryProgress
