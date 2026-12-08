// The offers and the featured products the panel saves (Stage D of docs/admin-plan.md).
//
// An offer, as the panel works with it and as save_offer takes it:
//   { id: null (new) or the id,
//     titleAr, titleEn, detailsAr, detailsEn,
//     startsOn: '2026-12-05', endsOn: '2026-12-12',    the last day counts
//     branchIds: null (every branch) or ['al-mahamid', …],
//     active: true,
//     image: null or 'al-mahamid/<id>.webp',            the picture's path in the bucket
//     items: ['1030757', …] }                           POS codes, in the order shown
// and, as the panel reads it back, who made it: createdBy (a login id) and createdByRole
// ('owner' or 'manager', the maker's role at that moment). save_offer sets both itself.
// No special prices in version 1: an offer lists products at the price the till gives them (the
// POS's own offer items, with عرض or "+" in their names, already carry their offer price).
//
// validateOffer is the site's copy of offer_problem in
// supabase/migrations/20261205160000_offers_featured.sql, so the panel can say what is wrong
// before it asks the database. The database checks again, and also that each product is sold by
// the offer's branches (the site cannot know that without the product data; the picker only
// offers products that are sold).

import { addDays, getSaudiToday } from './calendar.js'
import { isOfferImagePath } from './offerImage.js'

// The calendar helpers live in calendar.js (the shop uses them too); the panel's code imports them from here.
export { addDays, getSaudiToday }

export const OFFER_LIMITS = {
  title: 120,
  details: 500,
  items: 40,
  featured: 24,
}

// Every code the database can answer an offer or a featured list with, so each one has a sentence
// in the panel's texts ("not_allowed" and "unknown_branch" are shared with branch settings). A
// unit test checks the list against the SQL.
export const OFFER_ERROR_CODES = [
  'not_allowed',
  'unknown_offer',
  'owner_offer',
  'invalid_offer',
  'invalid_title',
  'invalid_details',
  'invalid_dates',
  'invalid_active',
  'invalid_branches',
  'invalid_items',
  'invalid_image',
]
export const FEATURED_ERROR_CODES = [
  'not_allowed',
  'unknown_branch',
  'invalid_featured',
]

const DATE_FORM = /^\d{4}-\d{2}-\d{2}$/

// A string whose trimmed length is between min and max.
function isShortText(value, min, max) {
  if (typeof value !== 'string') return false
  const { length } = value.trim()
  return length >= min && length <= max
}

// "2026-02-30" is not a date (new Date would quietly turn it into 2 March).
function isRealDate(text) {
  if (typeof text !== 'string' || !DATE_FORM.test(text)) return false
  const [year, month, day] = text.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  )
}

function hasNoDuplicates(list) {
  return new Set(list).size === list.length
}

// The first problem as a code (see OFFER_ERROR_CODES), or null when the offer is fine.
// The checks come in the same order as in the SQL function. branchIds must be real branch ids
// (the list of ids the panel knows).
export function validateOffer(offer, knownBranchIds) {
  if (!offer || typeof offer !== 'object' || Array.isArray(offer)) {
    return 'invalid_offer'
  }
  if (
    offer.id !== undefined &&
    offer.id !== null &&
    (typeof offer.id !== 'string' ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(
        offer.id,
      ))
  ) {
    return 'invalid_offer'
  }

  if (
    !isShortText(offer.titleAr, 1, OFFER_LIMITS.title) ||
    !isShortText(offer.titleEn, 0, OFFER_LIMITS.title)
  ) {
    return 'invalid_title'
  }
  if (
    !isShortText(offer.detailsAr, 0, OFFER_LIMITS.details) ||
    !isShortText(offer.detailsEn, 0, OFFER_LIMITS.details)
  ) {
    return 'invalid_details'
  }

  // ISO dates ("2026-12-05") sort like dates, so plain comparison works.
  if (
    !isRealDate(offer.startsOn) ||
    !isRealDate(offer.endsOn) ||
    offer.endsOn < offer.startsOn
  ) {
    return 'invalid_dates'
  }
  if (typeof offer.active !== 'boolean') return 'invalid_active'

  const { branchIds, items } = offer
  if (branchIds !== null && branchIds !== undefined) {
    if (
      !Array.isArray(branchIds) ||
      branchIds.length === 0 ||
      !hasNoDuplicates(branchIds) ||
      !branchIds.every((id) => knownBranchIds.includes(id))
    ) {
      return 'invalid_branches'
    }
  }

  if (
    !Array.isArray(items) ||
    items.length > OFFER_LIMITS.items ||
    !hasNoDuplicates(items) ||
    !items.every((code) => isShortText(code, 1, 50))
  ) {
    return 'invalid_items'
  }

  // The picture: none, or the path of one in the bucket (the database also checks that it is in
  // a folder this login may use).
  if (offer.image !== undefined && offer.image !== null) {
    if (!isOfferImagePath(offer.image)) return 'invalid_image'
  }
  return null
}

// A featured list: 0 to 24 codes, none twice. (The database also checks that the branch sells
// each one and that it is not pickup only.)
export function validateFeatured(codes) {
  if (
    !Array.isArray(codes) ||
    codes.length > OFFER_LIMITS.featured ||
    !hasNoDuplicates(codes) ||
    !codes.every((code) => isShortText(code, 1, 50))
  ) {
    return 'invalid_featured'
  }
  return null
}

// The offer as the database will keep it: every text trimmed, "every branch" as null.
export function cleanOffer(offer) {
  return {
    ...offer,
    id: offer.id ?? null,
    titleAr: offer.titleAr.trim(),
    titleEn: offer.titleEn.trim(),
    detailsAr: offer.detailsAr.trim(),
    detailsEn: offer.detailsEn.trim(),
    branchIds: offer.branchIds ?? null,
    image: offer.image ?? null,
  }
}

// A new offer for the form: running from today for a week, in the given branches.
export function emptyOffer(today, branchIds = null) {
  return {
    id: null,
    titleAr: '',
    titleEn: '',
    detailsAr: '',
    detailsEn: '',
    startsOn: today,
    endsOn: addDays(today, 7),
    branchIds,
    active: true,
    image: null,
    items: [],
  }
}

// Where an offer stands today: 'paused' (switched off), 'scheduled' (not started), 'ended' or
// 'running'. The last day counts. Today is a "YYYY-MM-DD" text.
export function getOfferStatus(offer, today) {
  if (!offer.active) return 'paused'
  if (today < offer.startsOn) return 'scheduled'
  if (today > offer.endsOn) return 'ended'
  return 'running'
}

// The offers as the panel lists them: running first, then scheduled, paused and ended, each group
// by its last day (the soonest to end first, the most recently ended first).
const STATUS_ORDER = ['running', 'scheduled', 'paused', 'ended']
export function sortOffersForPanel(offers, today) {
  const rank = (offer) => STATUS_ORDER.indexOf(getOfferStatus(offer, today))
  return [...offers].sort((a, b) => {
    const byStatus = rank(a) - rank(b)
    if (byStatus !== 0) return byStatus
    return getOfferStatus(a, today) === 'ended'
      ? b.endsOn.localeCompare(a.endsOn)
      : a.endsOn.localeCompare(b.endsOn)
  })
}

// Why this login may only look at an offer, or null when it may change it (the database decides
// again, in save_offer and delete_offer):
//   'owner':  an owner made it. Managers never change, pause or delete an owner's offer, even
//             one for their branch alone.
//   'branch': it is not for the manager's branch alone (another branch, several, or all).
// An owner changes every offer. An offer whose maker is not known counts as an owner's.
export function offerLockReason(staff, offer) {
  if (staff.role === 'owner') return null
  if (offer.createdByRole !== 'manager') return 'owner'
  const isMyBranchAlone =
    Array.isArray(offer.branchIds) &&
    offer.branchIds.length === 1 &&
    offer.branchIds[0] === staff.branchId
  return isMyBranchAlone ? null : 'branch'
}

export function canEditOffer(staff, offer) {
  return offerLockReason(staff, offer) === null
}

// Whether one of the offer's branches sells the product (branchIds null: any branch). The panel's
// picker lists only these. Pickup-only products can be in an offer, but are never featured.
export function isSoldBy(product, branchIds, allBranchIds) {
  const wanted = branchIds ?? allBranchIds
  return wanted.some((id) => product.prices?.[id] !== undefined)
}

// A copy of the list with the item at `index` moved one place up (direction -1) or down (1);
// the same list when it cannot move (it is already first or last).
export function moveItem(list, index, direction) {
  const target = index + direction
  if (target < 0 || target >= list.length) return list
  const moved = [...list]
  ;[moved[index], moved[target]] = [moved[target], moved[index]]
  return moved
}

// The codes of a list that none of the branches sells (or that left the product data): the
// panel asks to remove them when the branches of an offer change after its products were chosen.
// byCode is the catalog's Map of products; branchIds null means every branch.
export function findUnsoldItems(codes, byCode, branchIds, allBranchIds) {
  return codes.filter((code) => {
    const product = byCode.get(code)
    return !product || !isSoldBy(product, branchIds, allBranchIds)
  })
}
