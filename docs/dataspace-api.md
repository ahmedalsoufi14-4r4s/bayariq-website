# Switching the products to the DataSpace API (for Ahmed)

Today the products, names, units, prices and stock come from the POS stock reports of 29 Nov 2026 (`scripts/sources/stock-report/`). They are a stand-in. The DataSpace ERP API replaces them completely, and nothing else changes: orders, the panel, branch settings, offers, featured lists and everything the staff decided stay as they are, because all of it is kept by **POS code**, never by a row of the products table.

The new source is already written and tested with a made-up answer: `scripts/sources/dataspace-api/`. It is **not live**: `data/product-source.json` still points to the stock reports. On the day we get access, connecting it is mostly filling in one file, `mapping.js`.

## What is in `scripts/sources/dataspace-api/`

| File                         | What it does                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `mapping.js`                 | **The only file to edit.** How to ask the API (auth style, path, paging, rate limit, "changed since") and where each value is in its answer: item code, barcode, Arabic and English names, unit, category, price and quantity per branch, VAT, the till's offers, their branch codes vs ours, their units and categories vs ours. Cost fields are dropped on purpose (`dropFields`). |
| `client.js`                  | A small read-only client: GET only, the key as a header, Bearer or Basic, a timeout, retries with backoff (1 s, 2 s, 4 s…, or Retry-After), paging (page, offset or cursor) and a rate limit. The key is never printed or logged.                                                                                                                                                    |
| `mapItems.js`                | Reads the records through the mapping: one item per POS code, our branch ids, prices with VAT, cost fields removed first.                                                                                                                                                                                                                                                            |
| `toProducts.js`              | The items as the site's products (same shape as every source).                                                                                                                                                                                                                                                                                                                       |
| `report.js`                  | The dry run's report.                                                                                                                                                                                                                                                                                                                                                                |
| `incremental.js`             | "Only what changed since the last read", with a full read as the fallback.                                                                                                                                                                                                                                                                                                           |
| `load.js`                    | The only part that reads files and the network.                                                                                                                                                                                                                                                                                                                                      |
| `build.js`                   | `buildProducts()` for `npm run products`, once the source is switched. Always the real API, never a sample.                                                                                                                                                                                                                                                                          |
| `check.js`                   | `npm run api-check`, the dry run.                                                                                                                                                                                                                                                                                                                                                    |
| `fixtures/sample-items.json` | A **made-up** answer for the tests (not real data).                                                                                                                                                                                                                                                                                                                                  |

On this computer only (git-ignored, because it holds prices and stock): `.dataspace/samples/` (sample answers you put there), `.dataspace/snapshot.json` and `state.json` (the last read, for "changed since"), and `.dataspace/api-check-report.md` (the report).

## What the rest of the site expects

`scripts/build-products.js` reads `data/product-source.json`, imports `scripts/sources/<folder>/build.js`, waits for its `buildProducts()` and then reads its `SOURCE_DATE` (the date of the data). The products look like this:

```js
{
  id: '1030757',            // the POS code: unique, the key of every staff decision
  name: 'حليب المراعي 1 لتر', // Arabic, as the customer should read it
  category: 'dairy',         // an id of src/data/categories.json
  unit: 'piece',             // a key of products.units in src/i18n/ar.json (piece, kg = per kilo, carton…)
  prices: { 'kilo-14': 6.5, 'al-mahamid': 6.25 }, // with 15% VAT, only branches that sell it in stock
  pickupOnly: true,          // optional: cartons and packs the branches do not deliver
  image: 'images/products/1030757.webp', // optional: only when that file is of this product
  review: { … },             // optional: a question for the panel's price review
}
```

`build-products.js` then checks it (each id once, known categories, prices only for branches of `store.json`, no pickup-only featured product) and writes `public/data/`. If a check fails, it stops and says which product.

The API source fills it like this: `id` = the item code; `name` = the Arabic name; `category` = `mapping.categories` for the API's category, else the category the product has on the site today, else `other`; `prices` = the branches with a quantity above 0 and a price above 0, with VAT; `pickupOnly` = a carton, pack or bale unit, or the word كرتون in the name; `image` = when the product has a photo today. No `review`: if the API's prices are trustworthy, the panel's price review simply has nothing to answer.

## The day you get access

All commands in PowerShell, in the project folder.

1. **A sample answer first (no key needed).** Ask for one real answer of the items endpoint (a JSON file, even one page). Save it as `.dataspace\samples\items.json`. Check it has **no cost prices you would mind on this computer**: the folder is never committed, and the cost fields are dropped before anything else reads them.
2. **Fill in `mapping.js`** from that answer (or ask Claude to, with the file): `itemsAt`, `layout` (`nested` or `rowPerBranch`), the `fields`, `branchIds` (their branch codes → ours), new `units`, and `categories` if theirs map cleanly. Leave `pricesIncludeVat` until step 3 answers it.
3. **The dry run on the sample:**
   ```powershell
   npm.cmd run api-check
   ```
   Then open `.dataspace\api-check-report.md` and check:
   - **Summary:** most items "matched by POS code". Many "new" and "missing" mean the item code is not the POS code we use: fix `fields.code`.
   - **VAT:** which way the prices match today's (as given, or with 15% added). Set `pricesIncludeVat` to match, and run again until the report says "mapping.js says the same".
   - **Fields:** every mapped field the API did not give, and the fields of the answer nothing reads (maybe useful), the cost fields dropped, unknown branch codes and units. Fix `mapping.js` until only what really is missing is left.
   - **Price differences per branch, negative quantities, cartons:** spot-check a few with the family. Negative quantities count as "not in stock".
4. **The key.** Open `.env.secret` and paste after the `=` signs (nothing else, no quotes):
   ```
   DATASPACE_API_BASE_URL=https://…
   DATASPACE_API_KEY=…
   ```
   Set `api.auth` in `mapping.js` (`header` with its `headerName`, `bearer`, or `basic` with the key written as `user:password`), `path`, `paging`, and `requestsPerSecond` to their limit. The key is never committed, printed or put in a chat.
5. **The dry run on the API:**
   ```powershell
   npm.cmd run api-check
   ```
   With a key it reads the API (`-- --full` forces a full read; `-- --sample <file>` reads a file instead). A 401 or 403 means a wrong key, the wrong auth style, or our IP must be allowed. Check the report again, like step 3. Nothing on the site or in Supabase changes.
6. **Switch the live source, only after you approve the report.** Edit `data/product-source.json`:
   ```json
   { "source": "dataspace-api", "folder": "dataspace-api" }
   ```
   then:
   ```powershell
   npm.cmd run products
   git diff --stat public/data
   npm.cmd run sync-products
   ```
   Read what `products` prints (products per branch, featured, pickup only) and compare with today's numbers. Then commit `data/product-source.json`, `public/data/` and `data/product-sync.json` together and push. The deploy checks that the database holds the same data. To go back, point `product-source.json` to `stock-report` again and run the same three commands.
7. **Decisions about products the API does not have.** In the dashboard, **SQL Editor**:
   ```sql
   select * from public.orphan_overrides;
   ```
   It lists hidden products, featured items, offer items and review answers whose POS code is not in the new data. If the API changed the codes, they need to be chosen again in the panel; if the products are really gone, nothing has to be done (they are simply not shown). Nothing deletes them by itself.
8. **Clean up** (once the API data has been live for a while): delete `scripts/sources/stock-report/`, `data-source/`, the stock-report-only files in `data/` (`checked-prices.json`, `checked-carton-counts.json`, `pickup-only.json` if the API gives units, `hidden-products.json`, `attara-moves.json`, `category-rules.json` once `mapping.categories` covers it), and `price-check.md` and `attara-moves.md`. Keep `data/featured-products.json` (the default featured list) and `data/product-sync.json`.

## "Changed since" and full reads

When the API can give only what changed since a time, set `api.items.changedSince` in `mapping.js` (for example `{ param: 'updated_since' }`). Then each read asks only for the changes since the last successful read (minus 5 minutes, in case the clocks differ) and puts them into the full list saved in `.dataspace/snapshot.json`. A full read still happens when there is no saved list, when you pass `--full`, and at least every 7 days, because a "changed" read cannot see deleted items. Without `changedSince`, every read is a full read. Nothing runs by itself yet.

## Questions for the supervisor

1. **Docs and a sample:** the API documentation, the base URL, and one real answer of the items endpoint (with cost fields removed if possible).
2. **Auth:** which style (API key header, Bearer token, Basic), and does our IP need to be allow-listed? GitHub Actions has no fixed IP, which matters for a nightly update later.
3. **A read-only key** limited to items, prices and stock, with no access to costs, customers or accounting.
4. **The item code:** is it the same code the POS prints and our data uses today (like `1030757`)? Is it unique, or can one code be reused for two items? Is there a barcode field, and can one item have several barcodes?
5. **Prices:** per branch? Do they include the 15% VAT? Are they the shelf price the till charges?
6. **Quantities:** per branch, live or end of day? What does a negative quantity mean, and should it count as out of stock?
7. **Units:** the list of unit names, and how a carton or pack differs from one piece (one item code with two units, or two codes?).
8. **The till's offers:** are offer prices and their dates in the API?
9. **Changed since and limits:** can we ask for only what changed since a time? Page size, rate limit, and the best time of day to read.
10. **Branch codes:** their codes for Al Mahamid, Kilo 14, Al Hamdaniyah and Al Harazat.
11. **Later:** can orders from the website be sent back into the ERP as sales invoices (a write key, kept separate)?

## Later

Once the API is live and the report looks right for a while, a scheduled GitHub Action (or a Supabase Edge Function) can run `npm run products` and `npm run sync-products` every night, with the key as a repository secret, so prices and stock follow the till without anyone running a command. Not scheduled yet.
