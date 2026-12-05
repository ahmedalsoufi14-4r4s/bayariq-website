import { forBranch } from './branchProducts.js'
import { getSaudiToday } from './calendar.js'

// Keeps offers until the end of their validUntil day (Saudi time, the same day the database
// uses, whatever time zone the visitor's phone is in), soonest ending first. An offer from the
// database also has a first day (startsOn); one from offers.json does not, and starts at once.
// "YYYY-MM-DD" strings sort like dates, so plain string comparison works.
export function getActiveOffers(offers, now) {
  const today = getSaudiToday(now)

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
// row never breaks the home page. imageSrc turns the picture's path in storage into an address
// (the backend knows where its storage is). An English text the staff left empty shows the
// Arabic one, so the English page never has a blank title.
function readOffer(row, imageSrc) {
  if (
    typeof row?.id !== 'string' ||
    typeof row.title_ar !== 'string' ||
    row.title_ar.trim() === '' ||
    typeof row.validUntil !== 'string'
  ) {
    return null
  }
  const items = Array.isArray(row.items) ? row.items : []
  const text = (value) => (typeof value === 'string' ? value : '')
  return {
    id: row.id,
    title_ar: row.title_ar,
    title_en: text(row.title_en).trim() || row.title_ar,
    details_ar: text(row.details_ar),
    details_en: text(row.details_en).trim() || text(row.details_ar),
    image: typeof row.image === 'string' ? imageSrc(row.image) : null,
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
export function offersFromSettings(
  staticOffers,
  settings,
  imageSrc = (path) => path,
) {
  if (!Array.isArray(settings?.offers)) return staticOffers
  return settings.offers
    .map((row) => readOffer(row, imageSrc))
    .filter((offer) => offer !== null)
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

// "2026-12-06" -> "الأحد 6 ديسمبر" or "Sunday 6 December": the day in plain words, for sentences
// like "starts Sunday 6 December". The panel says it this way instead of "scheduled" or "ended".
export function formatDayName(isoDate, locale) {
  const [year, month, day] = isoDate.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  return (
    new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
    })
      .format(date)
      // Arabic puts a comma after the weekday ("الأحد، 6 ديسمبر"): people say it without.
      .replace('،', '')
  )
}
