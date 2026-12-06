# Switching the products to the DataSpace API (for Ahmed)

Today the products, names, units, prices and stock come from the POS stock reports of 29 Nov 2026 (`scripts/sources/stock-report/`). They are a stand-in. When the DataSpace API is ready, it replaces them completely, and nothing else changes: orders, the panel, branch settings, offers, featured lists and everything the staff decided stay as they are, because all of it is kept by **POS code**, never by a row of the products table.

## What the rest of the site expects

`scripts/build-products.js` reads `data/product-source.json`, imports `scripts/sources/<folder>/build.js`, and calls its `buildProducts()`. It must give back an array of products in this shape, and export `SOURCE_DATE` (the date of the data, `'2027-01-15'`):

```js
{
  id: '1030757',            // the POS code: unique, the key of every staff decision
  name: 'حليب المراعي 1 لتر', // Arabic, as the customer should read it
  category: 'dairy',         // an id of src/data/categories.json
  unit: 'piece',             // a key of products.units in src/i18n/ar.json (piece, kg = per kilo, carton…)
  prices: { 'kilo-14': 6.5, 'al-mahamid': 6.25 }, // with 15% VAT, only branches that sell it in stock
  pickupOnly: true,          // optional: cartons and packs the branches do not deliver
  image: 'images/products/1030757.webp', // optional: only when that file is of this product
  review: { … },             // optional: a question for the panel's price review (see below)
}
```

`build-products.js` then checks it (each id once, known categories, prices only for branches of `store.json`, no pickup-only featured product) and writes `public/data/`. If a check fails, it stops and says which product.

## Steps

1. **The key.** The API key goes only in the git-ignored `.env.secret` (and, for GitHub Actions, a repository secret), never in the repository, the site or a chat. Read it in `build.js` with `process.env`.
2. **The new source.** Create `scripts/sources/dataspace-api/build.js` (Claude can write it from the API's documentation) with:
   - the API calls (items, prices per branch, stock);
   - a map from the API's branch codes to the site's ids (`al-mahamid`, `kilo-14`, `al-hamdaniyah`, `al-harazat`);
   - the category of each item: the API's category if it has one that maps cleanly, else the rules in `data/category-rules.json` (moved into the new folder);
   - `pickupOnly` from the API's unit (carton, pack) if it has one, else from the name, as `scripts/lib/pickupOnly.js` does today;
   - a unit test next to it, like `scripts/sources/stock-report/*.test.js`.
3. **Point to it.** `data/product-source.json`:
   ```json
   { "source": "dataspace-api", "folder": "dataspace-api" }
   ```
4. **Build and compare.** `npm.cmd run products`. Read what it prints (products per branch, featured, pickup only) and compare with today's numbers. `git diff --stat public/data` shows which categories changed most.
5. **Upload.** `npm.cmd run sync-products`, then commit `public/data/` and `data/product-sync.json` together and push. The deploy checks that the database holds the same data.
6. **Decisions about products the API does not have.** In the dashboard, **SQL Editor**:
   ```sql
   select * from public.orphan_overrides;
   ```
   It lists hidden products, featured items, offer items and review answers whose POS code is not in the new data. If the API changed the codes, they need to be chosen again in the panel; if the products are really gone, nothing has to be done (they are simply not shown). Nothing deletes them by itself.
7. **Clean up** (once the API data has been live for a while): delete `scripts/sources/stock-report/`, `data-source/`, the stock-report-only files in `data/` (`checked-prices.json`, `checked-carton-counts.json`, `pickup-only.json` if the API gives units, `hidden-products.json`, `attara-moves.json`), and `price-check.md` and `attara-moves.md`. Keep `data/featured-products.json` (the default featured list) and `data/product-sync.json`.

## The price review with the API

The review questions (`review` on a product) exist because the stock reports had mistakes. If the API's prices are trustworthy, the new source gives no `review` at all, and the panel's price review simply says there is nothing to answer. If some checks are still wanted, the new `build.js` can add `review: { kind: 'price', reason: 'veryHigh', hideUntilAnswered: true }` to a product: it is then hidden until an owner answers, exactly as today (`src/lib/productReview.js`).

## Later

Once the API is in place, a scheduled GitHub Action (or a Supabase Edge Function) can run steps 4 and 5 every night, so prices and stock follow the till without anyone running a command.
