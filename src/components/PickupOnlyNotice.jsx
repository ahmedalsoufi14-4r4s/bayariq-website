import { useBranchLabel } from '../branch/useBranchLabel.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { fillIn } from '../lib/text.js'
import { AlertIcon, StoreIcon, TruckIcon } from './Icons.jsx'
import { BUTTON_OUTLINE, CARD } from './styles.js'

// Shown when a customer asks for delivery from a branch that only offers pickup for now
// ("delivers": false in store.json): the store's message, and one tap to pick the order up at
// that branch instead, or to have it delivered by alternative, the nearest branch that delivers
// (getDeliveryAlternative in src/lib/branchChoice.js; null when none reaches the customer).
// message is the sentence the branch's staff saved in the panel for this language, or null for
// the usual one.
// Like every warning it has an icon and clear text, never color alone. It is a box, so it lifts
// and glows under the pointer, and its icon wiggles.
function PickupOnlyNotice({
  message = null,
  alternative,
  onPickup,
  onChooseBranch,
  className = '',
}) {
  const { t } = useLanguage()
  const branchLabel = useBranchLabel()
  const texts = t.pickupOnly

  return (
    <div className={`space-y-3 p-4 text-sm ${CARD} ${className}`}>
      <p className="flex items-start gap-2 font-bold">
        <AlertIcon className="mt-0.5 size-5 shrink-0 text-main-ink motion-safe:card-active:animate-wiggle" />
        {message ?? texts.message}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onPickup}
          className={`${BUTTON_OUTLINE} min-h-11 px-4`}
        >
          <StoreIcon className="size-5 shrink-0" />
          {texts.pickup}
        </button>
        {alternative && (
          <button
            type="button"
            onClick={() => onChooseBranch(alternative)}
            className={`${BUTTON_OUTLINE} min-h-11 px-4`}
          >
            <TruckIcon className="size-5 shrink-0" />
            {fillIn(texts.deliverFrom, { branch: branchLabel(alternative) })}
          </button>
        )}
      </div>
    </div>
  )
}

export default PickupOnlyNotice
