// The store as the shop's pages use it: store.json, with what the panel changed on top of it.
// store.json stays the fallback: until the database answers, or when it never does, every value
// comes from there. A value from the database that is not usable (see branchSettings.js) is
// ignored too, so a half-written setting never breaks a page.
//
// What the panel changes, per branch: whether it delivers, the notice shown when it does not,
// its opening hours, and its delivery rules (zones with their fees, the minimum order and the
// free-delivery amount). Every branch of the result carries its own rules as `branch.delivery`:
// { zones, minimumOrder, freeFrom }.
//
// The delivery rules of the whole store (`store.delivery`), for the texts that are not about one
// branch (the strip at the top, the delivery page, the chat), are those of the first branch that
// delivers; the hours of delivery stay as written in store.json.
import { isUsableDelivery, isUsableHours } from './branchSettings.js'

function staticDelivery(store) {
  const { zones, minimumOrder, freeFrom } = store.delivery
  return { zones, minimumOrder, freeFrom }
}

function applyToBranch(store, branch, row) {
  const delivery = isUsableDelivery(row) ? row : staticDelivery(store)
  return {
    ...branch,
    delivers:
      typeof row?.delivers === 'boolean' ? row.delivers : branch.delivers,
    deliveryOffMessage: {
      ar: row?.deliveryOffMessage?.ar?.trim() ?? '',
      en: row?.deliveryOffMessage?.en?.trim() ?? '',
    },
    hours: isUsableHours(row?.hours) ? row.hours : branch.hours,
    delivery: {
      zones: delivery.zones,
      minimumOrder: delivery.minimumOrder,
      freeFrom: delivery.freeFrom,
    },
  }
}

// settings is the answer of get_public_settings(), or null.
export function applyPublicSettings(store, settings) {
  const rows = new Map(
    (Array.isArray(settings?.branches) ? settings.branches : []).map((row) => [
      row.id,
      row,
    ]),
  )
  const branches = store.branches.map((branch) =>
    applyToBranch(store, branch, rows.get(branch.id)),
  )
  const firstDelivering = branches.find((branch) => branch.delivers === true)
  return {
    ...store,
    branches,
    delivery: { ...store.delivery, ...(firstDelivering?.delivery ?? {}) },
  }
}

// The delivery rules that apply to a branch: its own when it delivers, the store's general ones
// otherwise (and before a branch is chosen).
export function getDeliveryRules(store, branch) {
  return branch?.delivers === true && branch.delivery
    ? branch.delivery
    : store.delivery
}

// The sentence for a branch that does not deliver: the one the panel saved in this language, or
// null so the page uses its usual one (pickupOnly.message in the texts).
export function getDeliveryOffMessage(branch, language) {
  return branch?.deliveryOffMessage?.[language] || null
}
