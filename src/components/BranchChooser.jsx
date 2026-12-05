import { useLayoutEffect, useRef, useState } from 'react'
import { useBranchChoice } from '../branch/BranchChoiceContext.js'
import { useBranchLabel } from '../branch/useBranchLabel.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import {
  getDeliveryAlternative,
  METHODS,
  sortByDistance,
  suggestBranch,
} from '../lib/branchChoice.js'
import { formatDistance } from '../lib/delivery.js'
import { getDeliveryOffMessage } from '../lib/storeSettings.js'
import { fillIn } from '../lib/text.js'
import { useStore } from '../settings/SettingsContext.js'
import {
  AlertIcon,
  CloseIcon,
  MapPinIcon,
  StoreIcon,
  TruckIcon,
} from './Icons.jsx'
import PickupOnlyNotice from './PickupOnlyNotice.jsx'
import {
  BUTTON_MAIN,
  BUTTON_OUTLINE,
  ICON_BUTTON,
  TEXT_BUTTON,
} from './styles.js'

const METHOD_ICONS = { delivery: TruckIcon, pickup: StoreIcon }

// A choice in a box. The whole box can be clicked; it lights up under the pointer and while
// pressed, and the chosen one (has-checked: it holds the checked radio) gets a green border.
const CHOICE =
  'flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border border-line p-3 transition duration-150 ease-out hover:border-main-ink hover:bg-main-soft has-checked:border-main-ink has-checked:bg-main-soft has-checked:ring-1 has-checked:ring-main-ink motion-safe:active:scale-98'

// Asks how the visitor wants their order (delivery or pickup) and from which branch. It opens by
// itself on the first visit, and from the header whenever they want to change it. It is a
// <dialog> opened with showModal(), like the cart's dialogs: Escape or the close button close it
// without saving. "Use my location" is optional: it suggests the nearest branch (for delivery,
// the nearest one that delivers that far), measured in the browser and never saved.
// Every branch is listed for both methods. One that only offers pickup says so, and choosing it
// for delivery shows why that is not possible yet, with one tap to pickup or to a branch that
// delivers (PickupOnlyNotice.jsx).
function BranchChooser() {
  const { t, language, localize } = useLanguage()
  const branchLabel = useBranchLabel()
  const store = useStore()
  const { choice, saveChoice, closeChooser, customerLocation } =
    useBranchChoice()
  const { place, status, locate } = customerLocation
  const texts = t.chooser
  const dialogRef = useRef(null)
  const [method, setMethod] = useState(choice?.method ?? 'delivery')
  const [branchId, setBranchId] = useState(choice?.branchId ?? '')

  useLayoutEffect(() => {
    dialogRef.current.showModal()
  }, [])

  // With a location, the branches show nearest first, each with its distance.
  const rows = place
    ? sortByDistance(place, store.branches)
    : store.branches.map((branch) => ({ branch, distanceKm: null }))
  const suggested = place
    ? suggestBranch({
        method,
        place,
        branches: store.branches,
        delivery: store.delivery,
      })
    : null
  const selected = store.branches.find((branch) => branch.id === branchId)
  // Delivery from a branch that only offers pickup cannot be confirmed.
  const isPickupOnly = method === 'delivery' && selected?.delivers === false
  const canConfirm = Boolean(selected) && !isPickupOnly

  function suggest(nextMethod, nextPlace) {
    const branch = suggestBranch({
      method: nextMethod,
      place: nextPlace,
      branches: store.branches,
      delivery: store.delivery,
    })
    if (branch) setBranchId(branch.id)
  }

  function chooseMethod(next) {
    setMethod(next)
    if (place) suggest(next, place)
  }

  async function useMyLocation() {
    const found = await locate()
    if (found) suggest(method, found)
  }

  // close() fires the dialog's "close" event, which calls closeChooser.
  function close() {
    dialogRef.current.close()
  }

  // A click on the dark backdrop lands on the <dialog> itself, not on its content.
  function handleClick(event) {
    if (event.target === dialogRef.current) close()
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (canConfirm) saveChoice({ method, branchId })
  }

  let locationNote = null
  if (status === 'locating') locationNote = texts.locating
  else if (status === 'failed') locationNote = texts.failed
  else if (place && suggested) {
    locationNote = fillIn(
      method === 'delivery' ? texts.suggestedDelivery : texts.suggested,
      { branch: branchLabel(suggested) },
    )
  }

  return (
    <dialog
      ref={dialogRef}
      onClose={closeChooser}
      onClick={handleClick}
      aria-labelledby="chooser-title"
      className="m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl bg-surface p-0 text-ink shadow-2xl backdrop:bg-black/50 dark:backdrop:bg-black/70"
    >
      <form onSubmit={handleSubmit} className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="chooser-title" className="text-xl font-bold">
              {texts.title}
            </h2>
            <p className="mt-1 text-sm text-muted">{texts.intro}</p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label={texts.close}
            className={`${ICON_BUTTON} -m-2.5 hover:bg-main-soft`}
          >
            <CloseIcon className="size-6 transition duration-300 ease-out motion-safe:group-hover:rotate-90" />
          </button>
        </div>

        <fieldset className="mt-5">
          <legend className="font-bold">{texts.method}</legend>
          <div className="mt-2 grid grid-cols-2 gap-3">
            {METHODS.map((option) => {
              const Icon = METHOD_ICONS[option]
              return (
                <label key={option} className={`group ${CHOICE}`}>
                  <input
                    type="radio"
                    name="method"
                    value={option}
                    checked={method === option}
                    onChange={() => chooseMethod(option)}
                    className="size-4 shrink-0 accent-main-ink"
                  />
                  <Icon className="size-6 shrink-0 text-main-ink motion-safe:group-hover:animate-hop" />
                  <span className="font-bold">{texts[option]}</span>
                </label>
              )
            })}
          </div>
        </fieldset>

        <fieldset className="mt-5">
          <legend className="font-bold">
            {method === 'delivery' ? texts.deliveryBranch : texts.branch}
          </legend>

          {/* Optional: a button, what it found, and what happens to the location. */}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
            <button
              type="button"
              onClick={useMyLocation}
              disabled={status === 'locating'}
              className={`${BUTTON_OUTLINE} min-h-11 px-4 text-sm`}
            >
              <MapPinIcon className="size-5" />
              {status === 'locating' ? texts.locating : texts.useLocation}
            </button>
            <span className="text-sm text-muted">{texts.optional}</span>
          </div>
          <p role="status" className="mt-1 text-sm">
            {locationNote}
          </p>
          {place && !suggested && method === 'delivery' && (
            <div className="mt-1 flex flex-wrap items-center gap-x-3 text-sm">
              <p className="flex items-start gap-1.5">
                <AlertIcon className="mt-0.5 size-4 shrink-0" />
                {texts.noneDelivers}
              </p>
              <button
                type="button"
                onClick={() => chooseMethod('pickup')}
                className={TEXT_BUTTON}
              >
                {texts.choosePickup}
              </button>
            </div>
          )}

          <div className="mt-3 space-y-2">
            {rows.map(({ branch, distanceKm }) => (
              <label key={branch.id} className={CHOICE}>
                <input
                  type="radio"
                  name="branch"
                  value={branch.id}
                  checked={branchId === branch.id}
                  onChange={() => setBranchId(branch.id)}
                  className="size-4 shrink-0 accent-main-ink"
                />
                <span className="min-w-0 flex-1">
                  <span className="block font-bold">{branchLabel(branch)}</span>
                  <span className="block text-sm text-muted">
                    {localize(branch, 'address')}
                  </span>
                  {branch.delivers === false && (
                    <span className="mt-0.5 flex items-center gap-1 text-sm">
                      <StoreIcon className="size-4 shrink-0 text-main-ink" />
                      {t.pickupOnly.badge}
                    </span>
                  )}
                </span>
                {distanceKm !== null && (
                  <span className="shrink-0 text-end text-sm">
                    {/* dir="ltr" keeps "2.1 km" in this order in Arabic too. */}
                    <span dir="ltr" className="block">
                      {fillIn(texts.distance, {
                        distance: formatDistance(distanceKm, language),
                      })}
                    </span>
                    {suggested?.id === branch.id && (
                      <span className="mt-0.5 inline-block rounded-full bg-accent px-2 text-xs font-bold text-on-accent">
                        {texts.nearest}
                      </span>
                    )}
                  </span>
                )}
              </label>
            ))}
          </div>
          {/* aria-live reads the notice as soon as it shows. */}
          <div aria-live="polite">
            {isPickupOnly && (
              <PickupOnlyNotice
                className="mt-3"
                message={getDeliveryOffMessage(selected, language)}
                alternative={getDeliveryAlternative({
                  branch: selected,
                  place,
                  branches: store.branches,
                  delivery: store.delivery,
                })}
                onPickup={() => setMethod('pickup')}
                onChooseBranch={(branch) => setBranchId(branch.id)}
              />
            )}
          </div>
          <p className="mt-2 text-sm text-muted">{texts.privacy}</p>
        </fieldset>

        <button
          type="submit"
          disabled={!canConfirm}
          aria-describedby={canConfirm ? undefined : 'chooser-hint'}
          className={`${BUTTON_MAIN} mt-5 w-full px-5 py-3 font-bold`}
        >
          {texts.confirm}
        </button>
        {!canConfirm && (
          <p id="chooser-hint" className="mt-2 text-center text-sm text-muted">
            {isPickupOnly ? texts.pickupOnlyHint : texts.chooseHint}
          </p>
        )}
      </form>
    </dialog>
  )
}

export default BranchChooser
