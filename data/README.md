# Product data

The products on the site come from the branch item files in `data-source/branches/`: one file per branch (Al Mahamid, Kilo 14, Al Hamdaniyah, Al Harazat), made from the POS stock reports of 29 Nov 2026 ([data-source/branches/README.md](../data-source/branches/README.md) explains every field). `npm run products` turns them into the small files the site loads from `public/data/`.

- **Prices already include 15% VAT.** `price` in the branch files is the price with VAT; nothing adds VAT again. The generated catalog says `vatIncluded: true`.
- A branch shows an item only when it is in stock (`inStock: true`) and has a price (`price` not null), at its own price. Each product on the site appears once, with `prices: { "kilo-14": 16.5, "al-harazat": 17 }` for the branches that have it.
- The POS adds the shop's carton count to many names ("حليب نيدو بودرة 6 \* 1800 جم" for one tin). When the website name of 22 Nov is the same product without that count, the site uses it (`data-source/website-names-2026-11-22.json`).
- The Nafhat Bun section (and products named "نفحة بن"), deleted items ("محذوف") and the till's "assorted items" codes are left out.

| File                                         | Contents                                                                                                                                                                                                                                       |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `../data-source/branches/*.json`             | The four branch files (no cost data). The POS PDFs themselves are git-ignored.                                                                                                                                                                 |
| `../data-source/website-names-2026-11-22.json` | The website names of 22 Nov, by product id, for the names without carton counts                                                                                                                                                              |
| `category-rules.json`                        | Keyword rules for products the 22 Nov data did not have: `starts` (the first words of the name) and `contains` (a word anywhere, used last). See `chooseCategory` in `scripts/lib/branchItems.js` for the order of all the rules.            |
| `featured-products.json`                     | The ids of the featured products, in the order they show. Each branch shows the ones it has.                                                                                                                                                  |
| `attara-moves.json`                          | The ids moved into the Attara category (`spices`). The readable list is `attara-moves.md`                                                                                                                                                      |
| `hidden-products.json`                       | Ids hidden by hand: the 200 of the 22 Nov review sheet and 3 that are not supermarket products                                                                                                                                                  |
| `checked-prices.json`                        | Ids the family has checked although the price checks flagged them: these show again                                                                                                                                                           |
| `*.xlsx`                                     | The old POS workbook. Git-ignored, because the repository is public                                                                                                                                                                            |

`npm run products` also writes `price-check.md`: the products the price checks hide until the family has looked at them (the same name at clearly different prices in one branch, a price three times higher in one branch than another, very high prices), and the names with a carton count whose price is for one piece.

Which products have a photo is in `public/data/photo-credits.json`. A photo shows only when its product id is on the site with the same name (without the carton count); the photos are in `public/images/products/`.

**The next update:** ask the family to export the same stock report from the POS as **Excel** instead of PDF, one per branch. The names come out readable, so the branch files can be made directly. Then replace the files in `data-source/branches/` and run `npm run products`.
