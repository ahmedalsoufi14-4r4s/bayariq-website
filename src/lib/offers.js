import { forBranch } from './branchProducts.js'

// Turns a Date into "YYYY-MM-DD" in the visitor's local time.
function toLocalISODate(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

// Keeps offers until the end of their validUntil day, soonest ending first. An offer from the
// database also has a first day (startsOn); one from offers.json does not, and starts at once.
// "YYYY-MM-DD" strings sort like dates, so plain string comparison works.
export function getActiveOffers(offers, now) {
  const today = toLocalISODate(now)

  return offers
    .filter(
      (offer) =>
        offer.validUntil >= today &&
        (!offer.startsOn || offer.startsOn <= today),
    )
    .sort((a, b) => a.validUntil.localeCompare(b.validUntil))
}

// The offers a visitor sees: the ones for every branch (no branchIds), and the ones that list the
// chosen branch. Before a branch is chosen, all of them.
export function getOffersForBranch(offers, branchId) {
  return offers.filter(
    (offer) =>
      !branchId || !offer.branchIds || offer.branchIds.includes(branchId),
  )
}

// An offer from get_public_settings() that is safe to use, or null: it needs an id, an Arabic
// title and a last day, and each of its products an id and a category (a product that left the
// product data has no category and is left out). Anything else is ignored, so a half-written
// row never breaks the home page.
function readOffer(row) {
  if (
    typeof row?.id !== 'string' ||
    typeof row.title_ar !== 'string' ||
    row.title_ar.trim() === '' ||
    typeof row.validUntil !== 'string'
  ) {
    return null
  }
  const items = Array.isArray(row.items) ? row.items : []
  return {
    id: row.id,
    title_ar: row.title_ar,
    title_en: typeof row.title_en === 'string' ? row.title_en : '',
    details_ar: typeof row.details_ar === 'string' ? row.details_ar : '',
    details_en: typeof row.details_en === 'string' ? row.details_en : '',
    image: typeof row.image === 'string' ? row.image : null,
    startsOn: typeof row.startsOn === 'string' ? row.startsOn : null,
    validUntil: row.validUntil,
    branchIds: Array.isArray(row.branchIds) ? row.branchIds : null,
    items: items.filter(
      (item) =>
        typeof item?.id === 'string' && typeof item.category === 'string',
    ),
  }
}

// The offers of the site: the database's when it answered (even none: the staff may have ended
// them all), otherwise the static offers.json. settings is the answer of get_public_settings().
export function offersFromSettings(staticOffers, settings) {
  if (!Array.isArray(settings?.offers)) return staticOffers
  return settings.offers.map(readOffer).filter((offer) => offer !== null)
}

// The products of an offer, from the category files loaded so far (byCategory), in the offer's
// order and at the chosen branch's prices (forBranch). Gives { products, unavailable, missing }:
// the products that branch sells, how many found products it does not sell, and how many of the
// offer's products belong to a category that is still loading. A product that is no longer in
// the files is left out of all three.
export function getOfferProducts(items, byCategory, branchId) {
  const found = items.flatMap(({ id, category }) => {
    const product = byCategory[category]?.find((item) => item.id === id)
    return product ? [product] : []
  })
  const products = forBranch(found, branchId)
  return {
    products,
    unavailable: found.length - products.length,
    missing: items.filter(({ category }) => !byCategory[category]).length,
  }
}

// "2026-11-30" -> "30 November 2026" (en-GB) or "30 نوفمبر 2026" (Arabic).
export function formatDate(isoDate, locale) {
  // new Date('2026-11-30') means midnight UTC, which is still the 29th in some time zones,
  // so we build the date from its parts in local time instead.
  const [year, month, day] = isoDate.split('-').map(Number)
  const date = new Date(year, month - 1, day)

  return new Intl.DateTimeFormat(locale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date)
}
