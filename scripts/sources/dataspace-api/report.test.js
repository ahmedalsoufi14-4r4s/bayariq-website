import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { MAPPING } from './mapping.js'
import { mapItems } from './mapItems.js'
import { buildReport, reportMarkdown } from './report.js'

const answer = JSON.parse(
  readFileSync(
    new URL('./fixtures/sample-items.json', import.meta.url),
    'utf8',
  ),
)

// The site's products of today, made up to go with the sample answer (prices with VAT).
const current = [
  // As the API gives it at Al Mahamid; 6.75 + 15% = 7.76 at Kilo 14.
  {
    id: '1001',
    name: 'حليب طازج 1 لتر',
    prices: { 'al-mahamid': 6.5, 'kilo-14': 7.76 },
  },
  // Same at Al Mahamid, nothing like it at Al Hamdaniyah.
  {
    id: '1002',
    name: 'مياه 40 * 330 مل',
    prices: { 'al-mahamid': 14, 'al-hamdaniyah': 20 },
    pickupOnly: true,
  },
  { id: '1003', name: 'أرز بسمتي 5 كيلو', prices: { 'al-mahamid': 50 } },
  // A code the POS reused: the site split it into 2000 and 2000-2; it is missing from the API.
  { id: '2000', name: 'قهوة', prices: { 'kilo-14': 30 } },
  { id: '2000-2', posCode: '2000', name: 'قهوة 2', prices: { 'kilo-14': 31 } },
]

const build = (mapping = MAPPING) => {
  const { items, diagnostics } = mapItems(answer.data, mapping)
  return buildReport({
    items,
    diagnostics,
    current,
    mapping,
    now: new Date('2026-12-14T09:00:00Z'),
  })
}

describe('buildReport', () => {
  const report = build()

  it('matches by POS code, and lists new and missing items', () => {
    expect(report.counts).toEqual({
      apiItems: 5,
      current: 4,
      matched: 3,
      added: 2,
      missing: 1,
      withoutArabicName: 1,
    })
    expect(report.added.map((item) => item.posCode)).toEqual(['1004', '1005'])
    expect(report.missing).toEqual([{ posCode: '2000', name: 'قهوة' }])
  })

  it('reads every price as given and with VAT added, to answer the VAT question', () => {
    expect(report.vat).toEqual({
      asGiven: 2,
      plusVat: 1,
      neither: 2,
      verdict: 'includesVat',
      setting: 'includesVat',
    })
    expect(report.priceDifferences).toEqual([
      {
        posCode: '1002',
        name: 'مياه كرتون 40 * 330 مل',
        branchId: 'al-hamdaniyah',
        current: 20,
        asGiven: 18,
        plusVat: 20.7,
      },
      {
        posCode: '1003',
        name: 'أرز بسمتي 5 كيلو',
        branchId: 'al-mahamid',
        current: 50,
        asGiven: 52,
        plusVat: 59.8,
      },
    ])
  })

  it('says when the prices look like they are without VAT', () => {
    const withoutVat = buildReport({
      items: [
        {
          posCode: '1001',
          nameAr: 'حليب',
          unit: 'piece',
          branches: {
            'al-mahamid': { price: 5.65, priceWithVat: 5.65, quantity: 1 },
            'kilo-14': { price: 6.75, priceWithVat: 6.75, quantity: 1 },
          },
          offers: [],
        },
      ],
      diagnostics: {},
      current,
      mapping: MAPPING,
      now: new Date(),
    })
    // 5.65 + 15% = 6.50 and 6.75 + 15% = 7.76: both fit only with VAT added.
    expect(withoutVat.vat.verdict).toBe('excludesVat')
    expect(withoutVat.vat.plusVat).toBe(2)
  })

  it('lists negative quantities, cartons, items without a price and running offers', () => {
    expect(report.negativeQuantities).toEqual([
      {
        posCode: '1002',
        name: 'مياه كرتون 40 * 330 مل',
        branchId: 'al-hamdaniyah',
        quantity: -2,
      },
    ])
    expect(report.cartons).toEqual([
      {
        posCode: '1002',
        name: 'مياه كرتون 40 * 330 مل',
        unit: 'كرتون',
        pickupOnlyToday: true,
      },
    ])
    expect(report.noPrice).toEqual([])
    expect(
      report.offers.map((offer) => [offer.posCode, offer.priceWithVat]),
    ).toEqual([['1003', 47.5]])
  })
})

describe('reportMarkdown', () => {
  it('writes every section, and warns when mapping.js disagrees about VAT', () => {
    const markdown = reportMarkdown(
      build({ ...MAPPING, pricesIncludeVat: false }),
      {
        source: 'sample sample-items.json',
        mode: 'a saved answer, not the API',
        at: '2026-12-14T09:00:00.000Z',
      },
    )
    for (const heading of [
      '## Summary',
      '## VAT',
      '## Fields',
      '## Price differences per branch',
      '## Negative quantities',
      '## Cartons and packs (pickup only)',
      '## New items',
      '## Missing items',
      "## The till's offers running now",
    ]) {
      expect(markdown).toContain(heading)
    }
    expect(markdown).toContain('**mapping.js says the opposite')
    expect(markdown).toContain(
      'Cost fields dropped on purpose (never read or kept): cost_price, last_purchase_price.',
    )
    expect(markdown).toContain(
      'Branch codes not in mapping.js (left out): 09 (1).',
    )
    // The names of the cost fields only, never a cost.
    expect(markdown).not.toMatch(/5\.1|4\.9/)
    // A "*" in a name does not turn into italics.
    expect(markdown).toContain('مياه كرتون 40 \\* 330 مل')
  })

  it('says nothing is wrong when mapping.js agrees', () => {
    const markdown = reportMarkdown(build(), {
      source: 'x',
      mode: 'y',
      at: 'z',
    })
    expect(markdown).toContain('mapping.js says the same.')
  })
})
