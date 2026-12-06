# Adding a new branch (for Ahmed)

A branch lives in three places: the site's file `src/data/store.json`, the database's `branches` table, and the product data (its stock report). Everything else (the branch dialog, the cart, the footer, the branches page, the chat, the map, JSON-LD, the panel's screens, the offer pictures' folders) reads those and follows on its own.

Below, the new branch is `al-safa` (Al Safa). Use a short id in small Latin letters and dashes; it never changes once orders exist.

## 1. The site: `src/data/store.json`

Copy one entry of `branches` and change it. Every detail the family has not given yet is `NEEDS-AHMED` (never invented):

- `id`: `al-safa`; `active`: **`false`** for now (the build leaves an inactive branch out completely, so nothing shows before it is ready).
- `name_ar` / `name_en` (the sign's name), `district_ar` / `district_en`.
- `phone`, `whatsapp` (international digits only, `9665XXXXXXXX`; "Send order" stays off until it is real).
- `hours` (rows) and `openingHours` (the short form, like `"Mo-Su 00:00-23:59"`).
- `address`, `mapsUrl`, `latitude`, `longitude` (from Google Maps: right-click on the shop → the numbers).
- `delivers`: `true` or `false` (`false` shows "للاستلام فقط", like Al Harazat).
- `photo`: `NEEDS-AHMED` until the storefront photo exists (step 5).

If the sign carries another name than أسواق بيارق الخير الاقتصادية (like Al Harazat), check `getBranchLabel` in `src/lib/branches.js`.

## 2. The database: a migration

The database refuses orders for a branch it does not know. Ask Claude for a migration like `supabase/migrations/20270101120000_branch_al_safa.sql` (it copies the entry of `store.json`, as `20261205120200_seed_branches.sql` did), with a new **order code** of 1 to 4 capital letters or digits that no branch has (orders are numbered `SF-1001`, …):

```sql
insert into public.branches (id, order_code, name_ar, name_en, district_ar, district_en, active, delivers, hours, opening_hours, zones, minimum_order, free_from)
values ('al-safa', 'SF', '…', '…', 'الصفا', 'Al Safa', true, false, '[…]'::jsonb, array['…'], '[…]'::jsonb, 20, 200)
on conflict (id) do nothing;
```

Then: `npx.cmd supabase db push --remote`, answer `Y`.

## 3. The products: its stock report

With the stock reports (until the DataSpace API):

1. Put the branch's file in `data-source/branches/` (same shape as the others, see its README), for example `safa.json`.
2. Add it to `BRANCH_FILES` in `scripts/sources/stock-report/branchItems.js` (`safa: 'al-safa'`) and its Arabic name to `branchName` in `scripts/sources/stock-report/build.js` (for `price-check.md`).
3. `npm.cmd run products`, then `npm.cmd run sync-products`, then commit `public/data/` and `data/product-sync.json`.

With the DataSpace API, the API's branch code is mapped to `al-safa` in its `build.js` (`docs/dataspace-api.md`).

## 4. Check, then turn it on

1. Set `"active": true` in `store.json`.
2. Run the checks (`npm run lint`, `npm test`, `npm run build`, `npm run check`). Some tests count the branches or name them; Claude updates those.
3. Commit and push. The deploy puts it on the site.
4. In the panel (`admin.html`), as an owner:
   - **الفرع** (Branch settings): choose the new branch, check delivery on or off, the zones and fees, the minimum order and the hours. **Save**.
   - **الفريق** (Users): **دعوة مدير فرع** with the manager's name, email and the new branch.
   - **المميزة** (Featured): its own list, or it keeps the store's default one.

## 5. Its photo

The family takes a photo of the storefront with its sign. Put the original in `photos/al-safa/`, add it to the list in `scripts/make-photos.js`, run `npm.cmd run images`, and set `photo` in `store.json`. Until then its card says "صورة الفرع: قريبًا".

## Closing a branch

Set `"active": false` in `store.json` and, in the database, `update public.branches set active = false where id = 'al-safa';` (SQL Editor). Its past orders stay (they are deleted after 12 months like all orders); its manager can be turned off in **الفريق**. Never delete the row: orders point to it.
