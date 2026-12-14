// The report of `npm run api-check`: what the API's data would change, before anything changes.
// Pure: buildReport() compares the API's items with the products the site has today, and
// reportMarkdown() writes it for reading. report.test.js tests both with a made-up answer.
import { markdownText } from '../../markdown.js'
import { roundMoney, toNumber } from './mapItems.js'
import { looksLikeCarton } from './toProducts.js'

// How many rows each list shows (the counts are always complete).
export const LIST_LIMIT = 50
const SAME = 0.005

const near = (a, b) => a !== null && b !== null && Math.abs(a - b) < SAME

// current: today's products (public/data/products/*.json): { id, posCode?, name, prices }.
// items, diagnostics: from mapItems. mapping: mapping.js. now: for the offers running today.
export function buildReport({ items, diagnostics, current, mapping, now }) {
  const currentByCode = new Map()
  for (const product of current) {
    const code = product.posCode ?? product.id
    if (!currentByCode.has(code)) currentByCode.set(code, product)
  }
  const incomingCodes = new Set(items.map((item) => item.posCode))

  const matched = items.filter((item) => currentByCode.has(item.posCode))
  const added = items.filter((item) => !currentByCode.has(item.posCode))
  const missing = [...currentByCode.entries()]
    .filter(([code]) => !incomingCodes.has(code))
    .map(([code, product]) => ({ posCode: code, name: product.name }))

  // Prices, per branch that has one both today and in the API. Each is read both ways: as the
  // API gives it, and with 15% VAT added. The way that matches today's price more often answers
  // the VAT question.
  const vat = { asGiven: 0, plusVat: 0, neither: 0 }
  const priceDifferences = []
  for (const item of matched) {
    const today = currentByCode.get(item.posCode).prices ?? {}
    for (const [branchId, branch] of Object.entries(item.branches)) {
      const currentPrice = toNumber(today[branchId])
      if (currentPrice === null || branch.price === null) continue
      const plusVat = roundMoney(branch.price * (1 + mapping.vatRate))
      if (near(branch.price, currentPrice)) vat.asGiven += 1
      else if (near(plusVat, currentPrice)) vat.plusVat += 1
      else {
        vat.neither += 1
        priceDifferences.push({
          posCode: item.posCode,
          name: item.nameAr,
          branchId,
          current: currentPrice,
          asGiven: branch.price,
          plusVat,
        })
      }
    }
  }
  let vatVerdict = 'unknown'
  if (vat.asGiven + vat.plusVat > 0) {
    vatVerdict = vat.asGiven >= vat.plusVat ? 'includesVat' : 'excludesVat'
  }

  const negativeQuantities = []
  const noPrice = []
  for (const item of items) {
    for (const [branchId, branch] of Object.entries(item.branches)) {
      if (branch.quantity !== null && branch.quantity < 0) {
        negativeQuantities.push({
          posCode: item.posCode,
          name: item.nameAr,
          branchId,
          quantity: branch.quantity,
        })
      }
    }
    const prices = Object.values(item.branches).map((branch) => branch.price)
    if (!prices.some((price) => price > 0)) {
      noPrice.push({ posCode: item.posCode, name: item.nameAr })
    }
  }

  const today = now.getTime()
  const runningOffers = items.flatMap((item) =>
    item.offers
      .filter((offer) => {
        const from = Date.parse(offer.from ?? '')
        const to = Date.parse(offer.to ?? '')
        return (
          (!Number.isFinite(from) || from <= today) &&
          (!Number.isFinite(to) || today <= to + 24 * 60 * 60 * 1000)
        )
      })
      .map((offer) => ({ posCode: item.posCode, name: item.nameAr, ...offer })),
  )

  return {
    counts: {
      apiItems: items.length,
      current: currentByCode.size,
      matched: matched.length,
      added: added.length,
      missing: missing.length,
      withoutArabicName: items.filter((item) => !item.nameAr).length,
    },
    added: added.map((item) => ({ posCode: item.posCode, name: item.nameAr })),
    missing,
    vat: {
      ...vat,
      verdict: vatVerdict,
      setting: mapping.pricesIncludeVat ? 'includesVat' : 'excludesVat',
    },
    priceDifferences,
    negativeQuantities,
    cartons: items.filter(looksLikeCarton).map((item) => ({
      posCode: item.posCode,
      name: item.nameAr,
      unit: item.unitRaw,
      pickupOnlyToday: currentByCode.get(item.posCode)?.pickupOnly === true,
    })),
    noPrice,
    offers: runningOffers,
    diagnostics,
  }
}

// ── The report as Markdown ───────────────────────────────────────────────────────────────────

const cell = (value) =>
  value === null || value === undefined ? '' : markdownText(String(value))

function table(headers, rows) {
  if (rows.length === 0) return ['None.', '']
  const lines = [
    `| ${headers.join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
    ...rows
      .slice(0, LIST_LIMIT)
      .map((row) => `| ${row.map(cell).join(' | ')} |`),
  ]
  if (rows.length > LIST_LIMIT) {
    lines.push('', `… and ${rows.length - LIST_LIMIT} more.`)
  }
  return [...lines, '']
}

const VAT_WORDS = {
  includesVat: 'the API’s prices already include VAT (pricesIncludeVat: true)',
  excludesVat: 'the API’s prices are without VAT (pricesIncludeVat: false)',
}

// source: 'API' or the sample file's name. mode: the read's mode and reason.
export function reportMarkdown(report, { source, mode, at }) {
  const { counts, vat, diagnostics } = report
  const vatMatchesSetting = vat.verdict === vat.setting
  const lines = [
    '# DataSpace API check (dry run)',
    '',
    `Read from: ${source} · ${mode} · ${at}`,
    '',
    'Nothing was changed: not the site, not Supabase. This file stays on this computer (git-ignored).',
    '',
    '## Summary',
    '',
    `- Items in the API: ${counts.apiItems}`,
    `- Products on the site today: ${counts.current}`,
    `- Matched by POS code: ${counts.matched}`,
    `- New (in the API, not on the site): ${counts.added}`,
    `- Missing (on the site, not in the API): ${counts.missing}`,
    `- Price differences: ${report.priceDifferences.length}`,
    `- Negative quantities: ${report.negativeQuantities.length}`,
    `- Look like cartons or packs: ${report.cartons.length}`,
    `- Without an Arabic name: ${counts.withoutArabicName} · without any price: ${report.noPrice.length}`,
    '',
    '## VAT',
    '',
    `Prices compared with today's (which include 15% VAT): ${vat.asGiven} match as the API gives them, ${vat.plusVat} match once 15% is added, ${vat.neither} match neither.`,
    '',
    ...(vat.verdict === 'unknown'
      ? ['No price could be compared, so the VAT question stays open.']
      : [
          `So it looks like ${VAT_WORDS[vat.verdict]}.`,
          vatMatchesSetting
            ? 'mapping.js says the same.'
            : `**mapping.js says the opposite (${VAT_WORDS[vat.setting]}): change pricesIncludeVat before switching.**`,
        ]),
    '',
    '## Fields',
    '',
    'Mapped fields the API did not give (field: records without it):',
    '',
    ...(Object.keys(diagnostics.missingFields).length === 0
      ? ['None.']
      : Object.entries(diagnostics.missingFields).map(
          ([field, count]) => `- ${field}: ${count}`,
        )),
    '',
    `Fields of the answer the mapping does not read: ${diagnostics.unusedFields.join(', ') || 'none'}.`,
    '',
    `Cost fields dropped on purpose (never read or kept): ${diagnostics.droppedFields.join(', ') || 'none'}.`,
    '',
    `Branch codes not in mapping.js (left out): ${
      Object.entries(diagnostics.unknownBranches)
        .map(([code, count]) => `${code} (${count})`)
        .join(', ') || 'none'
    }.`,
    '',
    `Units not in mapping.js (counted as a piece): ${
      Object.entries(diagnostics.unknownUnits)
        .map(([unit, count]) => `${unit} (${count})`)
        .join(', ') || 'none'
    }.`,
    '',
    `Records without a POS code (left out): ${diagnostics.withoutCode}.`,
    '',
    '## Price differences per branch',
    '',
    'Prices that match today neither as given nor with VAT added.',
    '',
    ...table(
      ['POS code', 'Name', 'Branch', 'Today', 'API as given', 'API + 15%'],
      report.priceDifferences.map((row) => [
        row.posCode,
        row.name,
        row.branchId,
        row.current,
        row.asGiven,
        row.plusVat,
      ]),
    ),
    '## Negative quantities',
    '',
    ...table(
      ['POS code', 'Name', 'Branch', 'Quantity'],
      report.negativeQuantities.map((row) => [
        row.posCode,
        row.name,
        row.branchId,
        row.quantity,
      ]),
    ),
    '## Cartons and packs (pickup only)',
    '',
    ...table(
      ['POS code', 'Name', 'Unit', 'Pickup only today'],
      report.cartons.map((row) => [
        row.posCode,
        row.name,
        row.unit,
        row.pickupOnlyToday ? 'yes' : 'no',
      ]),
    ),
    '## New items',
    '',
    ...table(
      ['POS code', 'Name'],
      report.added.map((row) => [row.posCode, row.name]),
    ),
    '## Missing items',
    '',
    ...table(
      ['POS code', 'Name today'],
      report.missing.map((row) => [row.posCode, row.name]),
    ),
    '## Items without any price',
    '',
    ...table(
      ['POS code', 'Name'],
      report.noPrice.map((row) => [row.posCode, row.name]),
    ),
    "## The till's offers running now",
    '',
    'For information only: version 1 of the site has no special prices.',
    '',
    ...table(
      ['POS code', 'Name', 'Branch', 'Offer price (with VAT)', 'From', 'To'],
      report.offers.map((row) => [
        row.posCode,
        row.name,
        row.branchId,
        row.priceWithVat,
        row.from,
        row.to,
      ]),
    ),
  ]
  return `${lines.join('\n').trimEnd()}\n`
}
