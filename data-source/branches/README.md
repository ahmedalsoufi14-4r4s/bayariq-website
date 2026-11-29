# Branch item files (29 Nov 2026)

Source: the POS stock report "قائمة المخزون" for each branch, exported as PDF on 29 Nov 2026.
The PDFs themselves are NOT in the repo: they contain cost prices and stock values.

| File | Branch | Rows | Shown on the site (in stock and priced) |
|---|---|---|---|
| `kilo14.json` | كيلو 14 | 14,596 | 12,409 |
| `hamdaniyah.json` | الحمدانية | 11,818 | 9,184 |
| `mahamid.json` | المحاميد | 9,206 | 6,795 |
| `harazat.json` | الحرازات (pickup only) | 13,085 | 9,347 |

20,254 different products are shown in at least one branch.

## Item fields

| Field | Meaning |
|---|---|
| `id` | Unique product id. Same as `posCode`, except when the POS uses one code for two different products: then the second one is `code-2`, the third `code-3` (ordered by name, the same in every branch). |
| `posCode` | Item number in the POS (string, keeps leading zeros). |
| `name` | Arabic name exactly as in the POS. |
| `unit` | Arabic unit from the POS: حبة, كيلو, ربطة, كيس, علبة, كرتون ... (`كيلو` = price per kilo). |
| `posGroup` | POS section: سوبر ماركت, خردوات / اواني منزلية, قسم العطارة و المكسرات, قسم نفحة بن, ... |
| `priceExVat` | POS price before VAT, as printed in the report. Reference only. |
| `price` | Price to show, in SAR, **already including 15% VAT**. Do not add VAT again. `null` when the POS price is 0 (do not show the item). |
| `inStock` | `true` when the quantity is above 0. Negative quantities count as 0 (Ahmed's rule). |
| `category` | Site category id from the 22 Nov data when the item existed then; otherwise a suggestion from similar names, or `null`. |
| `categorySource` | `old data`, `first two words`, `first word` or `null`. Suggestions are hints, not decisions. |
| `nameSource` | How the name was obtained (see below). |
| `priceCheck` | Present and `true` on about 400 rows where the VAT price could be one halala either way. |

Left out on purpose: cost, stock cost, stock value and exact quantities.

## How the data was read

- The PDFs have a broken Arabic text layer, so names were rebuilt from the font glyphs.
  Checked against the 38,356 names already known from the 22 Nov export: 99.3% identical.
  New names were also spot-checked against the rendered PDF.
- About 0.7% of names that mix Arabic with English model numbers in brackets (batteries, cables)
  may have a word or bracket out of order.
- `price` is worked out from the report totals, so it matches what the till charges
  (it matched the 22 Nov VAT prices in 98.4% of cases; simple rounding matched only 89.6%).
- 46 rows (0.1%) were skipped because their code and name could not be read reliably: `skipped-rows.json`.

## Next update

Ask the family to export the same report as Excel instead of PDF: the names come out readable and none of this decoding is needed.
