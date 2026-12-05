// A branch's settings, the ones the panel changes (Stage C of docs/admin-plan.md):
//   { delivers: true,
//     deliveryOffMessage: { ar: '', en: '' },
//     hours: [{ days_ar, days_en, time_ar, time_en }],
//     zones: [{ maxKm, fee, time_ar, time_en }],     nearest first
//     minimumOrder: 20,
//     freeFrom: 200 }
// This is also the shape get_public_settings() gives the shop for each branch.
//
// validateBranchSettings is the site's copy of branch_settings_problem in
// supabase/migrations/20261205150000_branch_settings.sql, so the panel can say what is wrong
// before it asks the database. The database checks again whatever the site says: place_order
// reads these same columns for every order, so a value it would not accept is never saved.

export const SETTINGS_LIMITS = {
  message: 300,
  text: 60,
  hoursRows: 7,
  zones: 5,
  maxKm: 50,
  fee: 100,
  minimumOrder: 10000,
  freeFrom: 100000,
}

// Every code the database can answer a save with, so each one has a sentence in the panel's
// texts. A unit test checks the list against the SQL.
export const SETTINGS_ERROR_CODES = [
  'not_allowed',
  'unknown_branch',
  'invalid_settings',
  'invalid_delivers',
  'invalid_message',
  'invalid_hours',
  'invalid_zones',
  'invalid_minimum',
  'invalid_free_from',
]

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

// A string whose trimmed length is between min and max.
function isShortText(value, min, max) {
  if (typeof value !== 'string') return false
  const { length } = value.trim()
  return length >= min && length <= max
}

function hasTexts(row, keys, min, max) {
  return (
    row !== null &&
    typeof row === 'object' &&
    keys.every((key) => isShortText(row[key], min, max))
  )
}

const HOURS_KEYS = ['days_ar', 'days_en', 'time_ar', 'time_en']
const ZONE_TEXT_KEYS = ['time_ar', 'time_en']

function isValidZone(zone, previousKm) {
  return (
    hasTexts(zone, ZONE_TEXT_KEYS, 1, SETTINGS_LIMITS.text) &&
    isNumber(zone.maxKm) &&
    isNumber(zone.fee) &&
    zone.maxKm > previousKm &&
    zone.maxKm <= SETTINGS_LIMITS.maxKm &&
    zone.fee >= 0 &&
    zone.fee <= SETTINGS_LIMITS.fee
  )
}

// The first problem as a code (see SETTINGS_ERROR_CODES), or null when the settings are fine.
// The checks come in the same order as in the SQL function.
export function validateBranchSettings(settings) {
  if (!settings || typeof settings !== 'object') return 'invalid_settings'
  if (typeof settings.delivers !== 'boolean') return 'invalid_delivers'

  const message = settings.deliveryOffMessage
  if (
    !isShortText(message?.ar, 0, SETTINGS_LIMITS.message) ||
    !isShortText(message?.en, 0, SETTINGS_LIMITS.message)
  ) {
    return 'invalid_message'
  }

  const { hours, zones } = settings
  if (
    !Array.isArray(hours) ||
    hours.length < 1 ||
    hours.length > SETTINGS_LIMITS.hoursRows ||
    !hours.every((row) => hasTexts(row, HOURS_KEYS, 1, SETTINGS_LIMITS.text))
  ) {
    return 'invalid_hours'
  }

  // Each zone reaches further than the one before it: the first zone that reaches a customer is
  // the one that sets the fee.
  if (
    !Array.isArray(zones) ||
    zones.length < 1 ||
    zones.length > SETTINGS_LIMITS.zones ||
    !zones.every((zone, index) =>
      isValidZone(zone, index === 0 ? 0 : zones[index - 1]?.maxKm),
    )
  ) {
    return 'invalid_zones'
  }

  const { minimumOrder, freeFrom } = settings
  if (
    !isNumber(minimumOrder) ||
    minimumOrder < 0 ||
    minimumOrder > SETTINGS_LIMITS.minimumOrder
  ) {
    return 'invalid_minimum'
  }
  if (
    !isNumber(freeFrom) ||
    freeFrom <= 0 ||
    freeFrom > SETTINGS_LIMITS.freeFrom ||
    freeFrom < minimumOrder
  ) {
    return 'invalid_free_from'
  }
  return null
}

// The settings as the database will keep them: every text trimmed.
export function cleanBranchSettings(settings) {
  const trimAll = (row) =>
    Object.fromEntries(
      Object.entries(row).map(([key, value]) => [
        key,
        typeof value === 'string' ? value.trim() : value,
      ]),
    )
  return {
    ...settings,
    deliveryOffMessage: trimAll(settings.deliveryOffMessage),
    hours: settings.hours.map(trimAll),
    zones: settings.zones.map(trimAll),
  }
}

// A row of get_public_settings() (or of the panel's form) that is safe to use: the same checks
// as when saving, so a half-written row never reaches the shop's pages.
export function isUsableDelivery(row) {
  return (
    Array.isArray(row?.zones) &&
    row.zones.length > 0 &&
    row.zones.every((zone, index) =>
      isValidZone(zone, index === 0 ? 0 : row.zones[index - 1]?.maxKm),
    ) &&
    isNumber(row.minimumOrder) &&
    row.minimumOrder >= 0 &&
    isNumber(row.freeFrom) &&
    row.freeFrom > 0
  )
}

export function isUsableHours(hours) {
  return (
    Array.isArray(hours) &&
    hours.length > 0 &&
    hours.every((row) => hasTexts(row, HOURS_KEYS, 1, SETTINGS_LIMITS.text))
  )
}

// One branch of the static store.json as settings, to fill the panel's form while the database
// has nothing of its own, and as the shop's fallback.
export function settingsFromStore(store, branch) {
  return {
    delivers: branch.delivers === true,
    deliveryOffMessage: { ar: '', en: '' },
    hours: Array.isArray(branch.hours) ? branch.hours : [],
    zones: store.delivery.zones,
    minimumOrder: store.delivery.minimumOrder,
    freeFrom: store.delivery.freeFrom,
  }
}

// The panel's form keeps every number as the text typed (so "2." while typing is not lost);
// these two turn settings into that draft and back. An empty or broken number becomes null, which
// validateBranchSettings then refuses.
function toNumberOrNull(text) {
  if (text === '' || text === null || text === undefined) return null
  const number = Number(text)
  return Number.isFinite(number) ? number : null
}

export function settingsToDraft(settings) {
  return {
    ...settings,
    zones: settings.zones.map((zone) => ({
      ...zone,
      maxKm: String(zone.maxKm),
      fee: String(zone.fee),
    })),
    minimumOrder: String(settings.minimumOrder),
    freeFrom: settings.freeFrom === null ? '' : String(settings.freeFrom),
  }
}

export function draftToSettings(draft) {
  return {
    ...draft,
    zones: draft.zones.map((zone) => ({
      ...zone,
      maxKm: toNumberOrNull(zone.maxKm),
      fee: toNumberOrNull(zone.fee),
    })),
    minimumOrder: toNumberOrNull(draft.minimumOrder),
    freeFrom: toNumberOrNull(draft.freeFrom),
  }
}
