// Turns the API's records into one plain item per POS code, through the mapping (mapping.js).
// Pure functions: mapItems.test.js tests them with a made-up answer.
//
// An item:
//   { posCode, barcode, nameAr, nameEn, unitRaw, unit, categoryRaw,
//     branches: { 'al-mahamid': { price, priceWithVat, quantity } },
//     offers: [{ branchId, price, priceWithVat, from, to }] }
// price is as the API gives it; priceWithVat is what the customer pays (the API's price when it
// already includes VAT, else that price + 15%).
//
// Cost fields (mapping.dropFields) are removed before anything else reads the record, so no cost
// can reach the site, the database, the report or a test snapshot.

// A field of a record: a dot path ('price.amount'), a function (record) => value, or null.
export function readField(record, spec) {
  if (spec === null || spec === undefined || record == null) return undefined
  if (typeof spec === 'function') return spec(record)
  return spec
    .split('.')
    .reduce((value, key) => (value == null ? undefined : value[key]), record)
}

// "16.50", 16.5, "١٦٫٥", "1,250.00" → a number; anything else → null.
export function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string' || value.trim() === '') return null
  const western = value
    .trim()
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/٫/g, '.')
    .replace(/,/g, '')
  const number = Number(western)
  return Number.isFinite(number) ? number : null
}

export const roundMoney = (amount) => Math.round(amount * 100) / 100

// The price the customer pays, from the API's price and the VAT setting.
export function withVat(price, mapping) {
  if (price === null) return null
  return mapping.pricesIncludeVat
    ? price
    : roundMoney(price * (1 + mapping.vatRate))
}

const isDropped = (key, mapping) =>
  mapping.dropFields.some((pattern) => pattern.test(key))

// A copy of the record without the cost fields, at any depth. dropped collects their names
// (only the names).
export function dropCostFields(value, mapping, dropped = new Set()) {
  if (Array.isArray(value)) {
    return value.map((entry) => dropCostFields(entry, mapping, dropped))
  }
  if (value === null || typeof value !== 'object') return value
  const kept = {}
  for (const [key, entry] of Object.entries(value)) {
    if (isDropped(key, mapping)) dropped.add(key)
    else kept[key] = dropCostFields(entry, mapping, dropped)
  }
  return kept
}

// The first part of a dot path ('price.amount' → 'price'): the field of the record it reads.
const topField = (spec) =>
  typeof spec === 'string' ? spec.split('.')[0] : null

const ITEM_FIELDS = ['code', 'barcode', 'nameAr', 'nameEn', 'unit', 'category']
const BRANCH_FIELDS = [
  'branch',
  'price',
  'quantity',
  'offerPrice',
  'offerFrom',
  'offerTo',
]

const text = (value) =>
  value === undefined || value === null ? null : String(value).trim() || null

// The key of a record, to merge "changed since" answers into the saved full list: the item for
// 'nested', the item and branch for 'rowPerBranch'.
export function recordKey(record, mapping) {
  const code = text(readField(record, mapping.fields.code))
  if (mapping.layout !== 'rowPerBranch') return code
  return `${code}|${text(readField(record, mapping.fields.branch))}`
}

// records: the API's records (all pages together). Gives { items, diagnostics }:
//   diagnostics.missingFields   { nameEn: 12 }: mapped fields absent from that many records
//   diagnostics.unusedFields    the record fields the mapping reads nowhere (maybe useful)
//   diagnostics.droppedFields   the cost fields that were removed (names only)
//   diagnostics.unknownBranches { '09': 3 }: branch codes not in mapping.branchIds
//   diagnostics.unknownUnits    { 'صندوق': 4 }: units not in mapping.units (counted as piece)
//   diagnostics.withoutCode     records with no POS code (left out)
export function mapItems(records, mapping) {
  const { fields } = mapping
  const dropped = new Set()
  const missing = {}
  const seenFields = new Set()
  const unknownBranches = {}
  const unknownUnits = {}
  let withoutCode = 0
  const byCode = new Map()
  const isNested = mapping.layout !== 'rowPerBranch'

  const countMissing = (name, value) => {
    if (fields[name] === null || fields[name] === undefined) return
    if (value === undefined || value === null || value === '') {
      missing[name] = (missing[name] ?? 0) + 1
    }
  }

  for (const raw of records) {
    const record = dropCostFields(raw, mapping, dropped)
    for (const key of Object.keys(record ?? {})) seenFields.add(key)
    for (const name of ITEM_FIELDS)
      countMissing(name, readField(record, fields[name]))

    const posCode = text(readField(record, fields.code))
    if (!posCode) {
      withoutCode += 1
      continue
    }
    const unitRaw = text(readField(record, fields.unit))
    if (unitRaw && !mapping.units[unitRaw]) {
      unknownUnits[unitRaw] = (unknownUnits[unitRaw] ?? 0) + 1
    }
    // The same code again (another branch row): the item's own fields come from the first one.
    const item = byCode.get(posCode) ?? {
      posCode,
      barcode: text(readField(record, fields.barcode)),
      nameAr: text(readField(record, fields.nameAr)),
      nameEn: text(readField(record, fields.nameEn)),
      unitRaw,
      unit: mapping.units[unitRaw] ?? 'piece',
      categoryRaw: text(readField(record, fields.category)),
      branches: {},
      offers: [],
    }
    byCode.set(posCode, item)

    const entries = isNested
      ? (readField(record, fields.branches) ?? [])
      : [record]
    for (const entry of Array.isArray(entries) ? entries : []) {
      if (isNested) {
        for (const key of Object.keys(entry ?? {})) {
          seenFields.add(`${topField(fields.branches)}[].${key}`)
        }
      }
      for (const name of BRANCH_FIELDS) {
        countMissing(name, readField(entry, fields[name]))
      }
      const code = text(readField(entry, fields.branch))
      const branchId = mapping.branchIds[code]
      if (!branchId) {
        const label = code ?? '(none)'
        unknownBranches[label] = (unknownBranches[label] ?? 0) + 1
        continue
      }
      const price = toNumber(readField(entry, fields.price))
      item.branches[branchId] = {
        price,
        priceWithVat: withVat(price, mapping),
        quantity: toNumber(readField(entry, fields.quantity)),
      }
      const offerPrice = toNumber(readField(entry, fields.offerPrice))
      if (offerPrice !== null) {
        item.offers.push({
          branchId,
          price: offerPrice,
          priceWithVat: withVat(offerPrice, mapping),
          from: text(readField(entry, fields.offerFrom)),
          to: text(readField(entry, fields.offerTo)),
        })
      }
    }
  }

  // The record fields the mapping reads (for nested: the branch list's entries too).
  const used = new Set()
  for (const name of [...ITEM_FIELDS, 'branches']) {
    const field = topField(fields[name])
    if (field) used.add(field)
  }
  for (const name of BRANCH_FIELDS) {
    const field = topField(fields[name])
    if (!field) continue
    if (isNested) used.add(`${topField(fields.branches)}[].${field}`)
    else used.add(field)
  }

  return {
    items: [...byCode.values()],
    diagnostics: {
      missingFields: missing,
      unusedFields: [...seenFields].filter((field) => !used.has(field)).sort(),
      droppedFields: [...dropped].sort(),
      unknownBranches,
      unknownUnits,
      withoutCode,
    },
  }
}
