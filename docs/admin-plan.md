# Control panel (admin) plan

A control panel for the store, backed by Supabase (Postgres, Auth, Realtime). The public site keeps working when Supabase is down: it falls back to the static files it uses today, and the WhatsApp order always goes out.

Setup commands for Ahmed: `docs/admin-setup.md`.

## Principles

- **Security first.** Row Level Security (RLS) on every table. Visitors (the `anon` role) can read only the public settings and can write only through one function, `place_order`. They can never read orders.
- **Portable.** Every table, policy and function is in SQL migration files in `supabase/migrations/`. All data access in the app goes through one module, `src/lib/backend/`. Moving off Supabase means rewriting that module and the auth part, not the pages. `docs/database-export.md` (Stage F) explains `pg_dump` and the move.
- **Customers never download admin code.** The panel is a separate page, `admin.html`, with its own bundle (a third input in `vite.config.js`, like `photo-credits.html`). It has `<meta name="robots" content="noindex, nofollow">` and no link from the shop. `@supabase/supabase-js` (approved) is used by the panel only; the shop calls the database with plain `fetch`.
- **No secrets in the repo, the site or the chat.** The site gets only the project URL and the publishable key, from `.env.local` (git-ignored) and GitHub Actions variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`). The secret key is used only by `npm run sync-products` (from the git-ignored `.env.secret`, or a GitHub secret) and by Edge Functions (a Supabase secret). Commands that need Ahmed's login or the database password are listed for Ahmed to run.
- **Every right is granted in a migration.** The Supabase project gives no role any right on new tables or functions by default, so each one is granted on purpose (`20261205130000_table_grants.sql`): the sync key may only insert upload rows and call the two sync functions; visitors have no table rights at all (only `place_order` and `get_public_settings`); logged-in users get exactly what the RLS policies allow. `supabase/tests/database-check.mjs` starts from the same empty defaults.
- **The server checks everything again.** The site's checks are for a friendly message; `place_order` and the panel functions repeat them, because a visitor can call the API directly.

## Product data source

The product data (products, names, units, prices, stock) is **temporary**: it comes from stock reports the accountants exported by hand, and it very likely has mistakes. When the DataSpace API arrives, everything from it is replaced by the API data. So:

- **One replaceable source.** `data/product-source.json` names the source (`"source": "stock-report-2026-11-29"`) and its folder (`"folder": "stock-report"`). Everything that only exists for this data lives in `scripts/sources/stock-report/`: reading the branch files, the carton-count rules, the pickup-only marks, the price checks, the hidden ids and the Attara moves, with their tests. `scripts/build-products.js` is generic: it asks the source for its products (`buildProducts()`), checks them, and writes `public/data/` with `source`, `sourceVersion` and `dataHash`.
- **The database records the source.** Every row of `products` and `product_prices` has `source` and `source_version`; each upload is a row of `product_sync_runs`; each order records the data that priced it.
- **Same data on the site and in the database.** `npm run sync-products` uploads exactly the files the site is built from (in batches into `product_import_rows`, then `finish_product_sync` swaps them in at once) and writes `data/product-sync.json`. The build stops when `public/data/` and that file differ (a plugin in `vite.config.js`), and the deploy compares with the database itself (`npm run sync-products -- --check`).
- **Staff decisions survive a replacement.** Everything done in the panel (hidden items, featured items, offer items, review decisions, name and carton fixes) is stored as an override keyed by the POS code (`pos_code`), with no foreign key to `products`. A sync deletes and refills products and prices, never overrides. Overrides for codes that are no longer in the data are listed by the view `orphan_overrides` (and the sync prints how many), for review; nothing deletes them.
- **Nothing heavy for temporary data.** The price review is a simple queue: approve, hide, or fix the name or carton answer.

### Switching to the DataSpace API later

1. Write `scripts/sources/dataspace-api/build.js` with `buildProducts()` (and `SOURCE_DATE`) that reads the API and returns the same product shape: `{ id (POS code), name, category, unit, prices: { branchId: price with VAT }, pickupOnly, image }`. The API key goes in `.env.secret` / a GitHub secret, never in the repo.
2. Set `data/product-source.json` to `{ "source": "dataspace-api", "folder": "dataspace-api" }`.
3. Run `npm run products`, then `npm run sync-products`, and commit `public/data/` and `data/product-sync.json`.
4. Review the codes listed by `orphan_overrides` in the panel (decisions about products the API does not have).
5. Delete `scripts/sources/stock-report/`, `data-source/` and the stock-report-only files in `data/` (`checked-*.json`, `pickup-only.json`, `hidden-products.json`, `attara-moves.json`, `category-rules.json` if the API gives categories), and `price-check.md`, `attara-moves.md`. Orders, the panel, branch settings and offers do not change.
6. Later still, a scheduled GitHub Action or Edge Function can run steps 3 on its own.

## Roles

| Role    | Who                                 | Sees and changes                                                                                                          |
| ------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `anon`  | every visitor                       | `get_public_settings()` and the public tables (branches, running offers, featured, hidden); `place_order`.                |
| owner   | the family (Ahmed is the first)     | everything, all 4 branches, the users screen, the price review                                                            |
| manager | one per branch, invited by an owner | only their branch: its orders, its settings, its hidden products, its featured products, its own offers                   |
| driver  | one per branch, invited by an owner | nothing in the tables or the panel; only the `driver_*` functions: the open delivery orders of their branch given to them |

Logins are invite-only (email + password); public sign-up is turned off in Supabase Auth. A user with no `staff` row, or with `active = false`, sees nothing (RLS returns no rows), even with a valid login.

Helper functions used by every policy (`security definer`, `stable`): `is_staff()` (owners and managers, never drivers), `is_owner()`, `my_branch()` (the manager's branch, null for owners), `can_see_branch(branch_id)`, and for drivers `my_driver_branch()`.

## Tables

All in the `public` schema, RLS on (`supabase/migrations/20261205120000_schema.sql`).

- **`branches`**: `id`, `order_code` (MH, K14, HD, HZ), names and districts, `active`, `delivers`, `delivery_off_message_ar/en`, `hours`, `opening_hours`, `zones` (maxKm, fee, times), `minimum_order`, `free_from`, `updated_at/by`. Everyone reads; changed through `save_branch_settings` (Stage C). Seeded from `store.json`.
- **`staff`**: `user_id`, `role` (owner, manager), `branch_id` (managers only), `display_name`, `active`. Each user reads their own row, owners all.
- **Product source** (replaced by each sync, staff read, only the sync writes): `product_sync_runs` (source, version, data_hash, product_count, status, times), `product_import_rows` (the upload in progress, no access but the sync), `products` (`pos_code`, name, category, unit, pickup_only, source, source_version, sync_id), `product_prices` (`pos_code`, `branch_id`, price with VAT, in_stock, source, source_version).
- **Overrides** (keyed by `pos_code`, kept across syncs): `hidden_products` (per branch), `featured_products` (per branch, with position), `offers` (titles and details ar/en, image, `starts_on`, `ends_on`, `branch_ids` or all, `active`) with `offer_items` (`pos_code`, position), `product_reviews` (`kind`: price, carton_count, name; `decision`: pending, approved, hidden, fixed; `fixed_name`, `carton_answer`, note, who and when). View `orphan_overrides`.
- **Orders** (staff of the branch read, nobody writes directly): `orders` (number, branch, mode, status, cancel reason, customer name and phone `9665XXXXXXXX`, district, time, notes, unlisted items, payment, change note, location link, distance, subtotal, delivery fee, total, language, product source and version, times), `order_items` (pos_code, name and unit copied at order time, quantity, unit price, line total, pickup_only), `order_status_history` (from, to, reason, `changed_by`, `changed_at`).

**Offers and prices:** no special offer prices in version 1. An offer lists products, and those can be the POS's own offer items (names with عرض or "+"), which already carry their offer price from the POS, so totals always match the till.

**Order number:** the branch's code and a running number, like `MH-1024`. It appears in the WhatsApp message and on the confirmation screen.

**Order data is deleted after 12 months:** a nightly `pg_cron` job runs `delete_old_orders()` (items and history go with the order). The privacy page will say so (Stage F, marked as a draft for the family).

## Functions

`supabase/migrations/20261205120100_functions.sql`. PostgreSQL lets everyone run a new function, so the file sets every right by hand.

| Function                                     | Called by    | Does                                                                                                                                                              |
| -------------------------------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `place_order(order jsonb)`                   | anon         | validates, saves, returns `{ number, subtotal, deliveryFee, total }`. See below.                                                                                  |
| `get_public_settings()`                      | anon         | one call: branch settings, running offers with their items, featured and hidden products per branch, review decisions, and which product data the database holds. |
| `set_order_status(id, status, reason)`       | staff        | checks the branch and the step, updates, writes the history row (who and when).                                                                                   |
| `start_product_sync` / `finish_product_sync` | service role | the two ends of `npm run sync-products`.                                                                                                                          |
| `delete_old_orders()`                        | pg_cron      | the 12-month cleanup.                                                                                                                                             |
| `save_branch_settings(branch, settings)`     | staff        | Stage C: an owner saves any branch, a manager only their own; checks every value, saves, records who and when. See "Branch settings" below.                       |
| `save_offer(offer)`, `delete_offer(id)`      | staff        | Stage D: create, change or delete an offer and its products; an owner any offer, a manager only one for their own branch alone. See "Offers and featured" below.  |
| `set_featured_products(branch, codes)`       | staff        | Stage D: replaces a branch's featured list (in order). See below.                                                                                                 |

### `place_order` checks

1. Honeypot: the hidden `website` field must be empty. If not: `order_refused`.
2. Phone: a Saudi mobile, stored as `9665XXXXXXXX` (accepts `05…`, `5…`, `+9665…`, `009665…`, Arabic digits). Name 1 to 60 characters; district, time, notes and unlisted items have length limits.
3. Branch exists and is active; delivery only from a branch with `delivers`.
4. Spam: at most 3 orders per phone in 10 minutes and 10 a day, and 60 per branch in 10 minutes.
5. 1 to 100 lines (or only unlisted items); each product is sold by that branch (in stock with a price), not hidden there or by a review; quantity a whole number from 1 to 99; no product twice.
6. No pickup-only product in a delivery order.
7. Delivery: subtotal at least the branch's minimum; the fee from the branch's zones and distance (free from `free_from`; unknown without a location; refused when too far).
8. Payment cash or card; change from 50, 100, 200 or 500, larger than the most the order can cost.
9. Prices and totals come from `product_prices`, never from the browser.

The site's version of these checks is `src/lib/orderValidation.js` (unit tests, and a test that its list of error codes is exactly the one in the SQL). `supabase/tests/database-check.mjs` runs all migrations in PGlite and tries 285 cases (RLS for visitors, managers and owners, every refusal, branch settings and `place_order` following them, the sync, the cleanup).

### Branch settings (Stage C)

`place_order` takes the branch's rules from the `branches` row on every order (`delivers`, `minimum_order`, `zones`, `free_from`), never from the site, so a saved setting is the rule for the very next order. `save_branch_settings(branch, settings)` is the only way a login changes that row (the table has no write right), and it refuses anything `place_order` could not work with:

- `delivers` a real true or false; the message shown when delivery is off, up to 300 characters in each language (empty: the usual sentence);
- 1 to 7 rows of hours, 1 to 5 zones (nearest first and strictly growing, up to 50 km, a fee from 0 to 100, the arrival time in both languages), a minimum order from 0 to 10000, and a free-delivery amount that is a number above 0 and never below the minimum (a `null` there would read as "free for everyone" on a site that compares a total with it);
- an owner may save any branch, a manager only their own (`can_see_branch`), a disabled or unknown login nothing.

The site's copy is `src/lib/branchSettings.js` (`validateBranchSettings`, so the panel can say what is wrong before asking; a unit test checks that its error codes are exactly the ones the SQL raises, and that each has a sentence in both languages). `openingHours` (for search engines) is not changed here: it is built into the pages from `store.json`.

`can_see_branch` once answered `null` (not `false`) for a login with no staff row, which passed `if not can_see_branch(…)` in `set_order_status`: migration `20261205145000_can_see_branch_never_null.sql` fixes it, and `database-check.mjs` has a case for each function.

### Offers and featured (Stage D)

No special prices in version 1: an offer picks products, each shown at the price the till gives it (among them the POS's own offer items, names with عرض or "+"). Everything is keyed by the POS code, so it survives a replacement of the product data (a code that is gone has no category in `get_public_settings`, is skipped by the shop, and is listed by `orphan_overrides`). `save_offer`, `delete_offer` and `set_featured_products` are the only way a login writes `offers`, `offer_items` and `featured_products` (migration `20261205160000_offers_featured.sql` takes the direct write rights away; the row policies stay as a second fence). They check everything again:

- an offer: an Arabic title (1 to 120 characters), an optional English one, details up to 500 characters in each language, two real dates with the last not before the first (the last day counts, Saudi time), `active` true or false, `branchIds` null (every branch) or real, active branches none twice, and 0 to 40 products, none twice, each in stock at one of the offer's branches (every branch for null). An owner saves any offer; a manager only one for their own branch alone, and cannot change an offer for other branches or for all of them (`can_edit_offer`, never null);
- a featured list: 0 to 24 codes, none twice, each sold by that branch and not pickup only (a carton or pack is never featured, as in the build); an owner any branch, a manager their own. An empty list means "no choice": the shop shows its default list.

The site's copy of these rules is `src/lib/offerSettings.js` (`validateOffer`, `validateFeatured`; a unit test checks that its error codes are exactly the ones the SQL raises, and that each has a sentence in both languages). `get_public_settings` now gives the products of an offer and of a featured list as `{ id, category }`. On the shop, `SettingsProvider` turns them into `useVisibleOffers()` (running today, for the chosen branch) and `usePublicFeatured()`; the offers band and the chat use the first, `ProductsProvider` the second (`chooseFeatured`: the staff's list once every category file it needs has loaded, until then the default one). The panel's pickers search the site's own product files (`loadProducts` in `src/lib/backend/staticProducts.js`: the same files the sync uploads), so Arabic spelling variants and English search words work.

**Offer pictures:** the public Storage bucket `offer-images` (migration `20261205170000_offer_images.sql`) has one policy, insert: an owner may upload into the folder `all` or any branch's folder, a manager only into their own branch's folder, only `.webp` or `.jpg` files, at most 2 MB; reading is public and nobody can update or delete through the API. The browser makes the picture ready first (cut to 16 to 9, at most 1280 px wide, saved again as WebP, which drops the EXIF and GPS data) and uploads it as soon as it is chosen, so the preview shows it. `save_offer` accepts an `image` path only in the same shape (`<folder>/<uuid>.webp` or `.jpg`) and the same folders: an owner `all` or an active branch, a manager their own branch (`invalid_image`), so an offer cannot show a picture from another branch's folder. A picture replaced or left by a cancelled wizard stays in the bucket (it is not worth a clean-up job, and "Undo" after a delete needs it).

**Days:** the shop and the panel read the date in Saudi time (`getSaudiToday`, Asia/Riyadh), the same as the database, whatever the visitor's computer says.

Known limits: the products of an offer cannot be dragged (Up and Down buttons instead); the product search finds the POS code but the data holds no other barcode; a product hidden in Stage E is not taken out of a featured list or an offer by the database (the shop does not show it anyway).

## Order status flow

```
new → preparing → out_for_delivery (delivery) → delivered
               → ready_for_pickup (pickup)   → picked_up
out_for_delivery → delivery_failed (the driver, with a reason) → preparing (the manager), or cancelled
any step before the last → cancelled (reason required)
```

The same rules are in SQL (`order_step_allowed`) and in `src/lib/orderStatus.js` for the panel's buttons. Colours on the panel always come with an icon and a word.

## Drivers, payments and tracking (`20261213120000_drivers.sql`)

- **Assignment:** a trigger on `orders` gives a new delivery order to `branch_driver(branch)` (the branch's first driver who is on) in `orders.driver_id`; a trigger on `staff` gives the waiting new and preparing orders of a branch to a driver who is added or turned on there. Changing the driver of one order by hand is only a column update (no screen yet).
- **The driver's functions** (granted to `authenticated`, each checks a driver who is on, their branch and that the order is theirs): `driver_orders()` (open orders with the customer's details; the day's finished ones with only number, district, total, payment and time), `driver_pick_up`, `driver_deliver(method, amount)` (writes `order_payments`), `driver_fail(reason, note)`. Every step is a row of the order's history with the driver's id. Drivers poll (`REFRESH_MS`), because Realtime would need table rights they do not have.
- **Payments:** `order_payments`, one row per delivered order (method, amount, driver, who recorded it, when, and when the cash reached the branch and from whom). A manager's own "delivered" records the payment as at the branch. `payments_summary(date)` (managers today, owners any day) and `hand_over_cash(branch, driver)`; same shape in `src/lib/payments.js` for the mock.
- **Tracking:** `orders.tracking_token`, 64 random hex digits. `place_order` (a wrapper around the old function, renamed `place_order_checked`, closed to everyone) gives it back; the shop adds `#/track/<number>?k=<token>` to the WhatsApp message and the confirmation. `track_order(number, token)` (anon) gives only the number, branch, mode, status, times and step times. `src/lib/orderTracking.js` turns them into the steps the page shows.
- **Screens:** `driver.html` (`src/driver.jsx`, `src/driver/`, texts in `src/i18n/driver.*.json`, `public/driver.webmanifest`), the panel's **مدفوعات اليوم** (`PaymentsSummary.jsx`, a card at the top of the Orders screen) and "بلا مندوب" warnings (`driverWarning`), the Team screen's third role, and the shop's `#/track/…` page (`TrackPage.jsx`).

## The backend module (`src/lib/backend/`)

- `config.js`: the URL and publishable key from `import.meta.env`; `isBackendConfigured()`.
- `rest.js` (the shop): `placeOrder(order)` → `saved` (with the number), `refused` (with the code) or `offline`; `getPublicSettings()` → the settings or null. Plain `fetch`, with time limits.
- `mock.js`: the same in memory, for the Playwright build (`.env.e2e` sets `VITE_BACKEND=mock`); a test can make it answer `offline` or refuse with a code through localStorage.
- `index.js`: the only import for pages and components.
- `admin.js` (panel only, the panel's door): picks `adminSupabase.js` (`@supabase/supabase-js`, made on first use) or, in the Playwright build, `adminMock.js` (two test logins). From Stage B: sign in and out, the reset-password link, the staff row, orders with filters, the count of new orders, an order's items and history, live updates (Realtime, which applies the same RLS), and `set_order_status`. From Stage C: every branch's settings (`listBranchSettings`) and saving them (`saveBranchSettings`, the `save_branch_settings` function). From Stage D: offers (`listOffers`, `saveOffer`, `deleteOffer`) and featured lists (`listFeatured`, `saveFeatured`), and `loadProducts` (the site's product files, for the pickers). Later stages add visibility, reviews and staff.
- `mockOrders.js`, `mockSettings.js`: the in-memory orders and branch settings, kept in localStorage, so the shop's mock and the panel's mock share them between tabs like two computers share the database. The shop's mock refuses like `place_order` (delivery from a branch that stopped delivering, below the minimum, too far). `mockAccounts.js` holds the two test logins.

## How the public site changes

- **Order form (Stage B):** a required phone field and a hidden honeypot field.
- **Send order (Stage B):** save with `place_order` (up to 6 seconds), then open WhatsApp with the order number in the message, then show the number on a confirmation screen. If the database does not answer, WhatsApp still goes out without a number. If it refuses, the customer sees why. WhatsApp is opened so the browser does not block it after the wait.
- **Runtime settings (Stage C, D, and then E):** `SettingsProvider` (`src/settings/`) asks `get_public_settings()` once when the page opens, without blocking it, and again after the database refused an order (the page's copy may be out of date). Until it answers, or when it never does, every value comes from `store.json`; a value from the database that is not usable is ignored (`src/lib/storeSettings.js`). From Stage C each branch carries its own rules (`branch.delivery`: zones, minimum, free amount) and whether it delivers, its hours and its delivery-off message: the cart, the progress bar, the order form, the branch chooser, the delivery page, the top strip, the banner and the chat use the chosen branch's (or, before one is chosen, the first delivering branch's). A saved delivery choice from a branch that stopped delivering no longer fits, and the visitor chooses again. The hours of delivery stay in `store.json`.
- **Offers and featured (Stage D):** the offers band, its cards (a link to the offer's page) and the chat's offers answer read the panel's running offers for the chosen branch, and the home page's featured row the branch's own list; `offers.json` and `catalog.json`'s featured products are the fallback. A new page, `#/offer/<id>`, lists an offer's products at their usual prices.
- **Price-check products (Stage E, built):** the build marks the flagged prices `needs_review` (part of the data hash; every carton count stays on the site while it waits, the ones whose price leans to one piece under the one-piece name, so "whole pack" saves the name with the count as a fixed name) and leaves them out of the counts, the featured list and the first place of every category; `public/data/review.json` lists their ids. The shop shows one only when the database says "approved" or "fixed" (`applyProductSettings`); `place_order` refuses one without such a decision. Without the database they stay hidden.

## Panel screens (`admin.html`)

Arabic first, RTL, English toggle, works on a phone. The site's colours and font, calmer: white surfaces, green header, red only for the main action and new orders; tables on desktop, cards on phones.

1. **Login:** email and password; "forgot password" sends a reset link.
2. **Orders (home):** live list (new orders appear without refresh, with a short sound and a badge, also in the tab title). Filters: branch (owners), status, dates. Details: items, totals, customer, phone (call or WhatsApp), delivery or pickup, location link, notes, payment and change, history. Buttons for the next allowed step; cancel asks for a reason.
3. **Branch settings (Stage C):** the second screen, next to Orders (the orders screen stays on the page, hidden, so new orders keep their sound, badge and title). An owner picks the branch; a manager has theirs. Delivery on or off, the message when off (ar/en), zones and fees, minimum order, free-delivery amount, hours; checked before saving and again by the database.
4. **Offers (Stage D):** create, edit, pause and delete (titles and details ar/en, first and last day, branches, an on/off switch, products picked by search and put in order, including the POS's own offer items); the list shows each offer as running, scheduled, paused or ended. **Featured products (Stage D):** per branch, search, order and remove; no pickup-only products. The picture of an offer is chosen in the first step (see below).

**Reworked for shop managers (before Stage E):** the three screens were redone for people who are not technical. Offers are made in five steps (name, products, days on a calendar, branches, preview, then publish), the products are chosen with one search box that suggests from the second letter, English texts are optional, every save says so, every error says what to do, deleting and clearing ask first and can be undone, and the panel has a bottom tab bar on phones. 5. **Products (Stage E, built):** one search box (as in offers) with a big shown/hidden switch per branch (a manager only theirs, all through `hidden_products`, saved at once with an Undo); a list of what is hidden; and, for owners, the **price review**: cards for the products the build could not decide (Important first, then Optional) with the question in plain Arabic and big answers: correct, hide, fix the name (price questions), one piece or the whole pack (carton questions). Answers are rows of `product_reviews` keyed by POS code (the database stamps who and when), apply in the shop at runtime, and the card leaves the list; owners see how many are waiting as a counter on the Products tab. Codes no longer in the data (`orphan_overrides`) are listed for review. 6. **Users (owners only, Stage F, built):** the **الفريق** tab (`UsersScreen.jsx`): the people of the panel (owners first, "this is you", on / invited and not signed in yet / off), **invite a branch manager** (name, email, branch; the Arabic invite email's link opens `admin.html`, which asks for a password first, `isInviteLink`), **send the invite again** while it waits, **change a manager's branch** (with Undo), **turn a login off** (after a question, with Undo) or on. Rules in SQL (`20261206120000_staff_users.sql`): `list_staff`, `add_staff_member`, `set_staff_branch`, `set_staff_active`, owners only, never yourself, never the last owner; the staff table stays closed to direct writes. Inviting and turning off run in the Edge Functions `invite-staff` and `set-staff-active` (`supabase/functions/`, JavaScript): they hold the secret key (`STAFF_SECRET_KEY`, a Supabase secret), call the SQL functions **with the owner's own login** (so the database decides), then create the login and send the invite (`auth.admin.inviteUserByEmail`) or block and unblock it (`ban_duration`), so a login that is off cannot sign in at all. Their logic is plain JavaScript (`_shared/staffActions.js`, unit-tested with stand-ins); `serve.js` is the only part that needs Deno. The form's rules (`_shared/staffRules.js`) are shared with the panel (`src/lib/staffRules.js`).

## Stages

Each stage: lint, format:check, build, `npm test`, `npm run check` green, then commit and push, and a 5-line report. Anything needed from Ahmed goes into `NEEDS_FROM_AHMED.md`.

- **A. Database and backend module (done):** the product source split, migrations (tables, RLS, helpers, `place_order`, `set_order_status`, `get_public_settings`, the sync functions, the cleanup job, the branch seed), `npm run sync-products` with the build check and the deploy check, `src/lib/backend/` (config, rest, mock), `orderValidation.js`, `orderStatus.js`, `orderNumber.js` with unit tests, the PGlite database check, `.env.local`, the e2e build in `dist-e2e/` with the mock backend, and the real build in the deploy job.
- **B. Orders (done):** the mobile and honeypot fields, save then WhatsApp with the number (the window opens during the tap), the confirmation screen (the cart empties and becomes "your last order"), a sentence for every refusal; `admin.html` (`noindex`) with sign-in, "forgot password", the live orders screen (filters, badge, tab title, sound, connection state) and the order dialog (call or WhatsApp the customer, status steps, cancel with a reason, history with who and when). Because orders are saved from this stage on, the privacy page's sections "طلبك" and "موقعك" were rewritten here (from Stage F) and carry a draft note until the family approves them. Playwright tests for both against the mocks (`e2e/orders.spec.js`, `e2e/admin.spec.js`).
- **C. Branch settings (done):** the screen, `save_branch_settings` (and `branch_settings_problem`), the site reads the settings at runtime with the static fallback (`SettingsProvider`), each branch with its own rules, `place_order` and the shop's mock following them, and the `can_see_branch` fix. Tests: `branchSettings` and `storeSettings` unit tests, new database cases for `save_branch_settings` and for `place_order` following the settings, `e2e/settings.spec.js` (11 tests: the saved values reaching the shop, a stale page being refused, validation, a manager, 360 and 1280 screenshots).
- **D. Offers and featured (done):** the Offers and Featured products screens (`OffersScreen`, `FeaturedScreen`, `ProductChooser`), `save_offer`, `delete_offer`, `set_featured_products` (and `offer_problem`, `featured_problem`, `can_edit_offer`), the direct write rights taken away, `get_public_settings` with `{ id, category }` products, the shop's offers band, offer page and featured row following them with the static fallback, and `joinProducts` listing a product once by its id. Tests: `offerSettings`, `offers`, `featured` unit tests, 88 new database cases (offers, featured, who may do what, direct writes refused, the public settings), `e2e/offersPanel.spec.js` (11 tests: an offer reaching the home page and its own page, pause, edit and delete, days, validation, one branch only and a manager, the featured list in its order, a pickup-only product not offered, 360 and 1280 screenshots).
- **E. Products:** hide and show per branch, the simple price review queue, review-flagged products in the build, runtime hiding and decisions, orphan overrides.
- **F, second part (built, 8 Dec 2026):** offers belong to who made them (`offers.created_by_role`, `20261206140000_offer_creators.sql`): a manager only sees an owner's offer, even for their branch alone (`owner_offer`, "هذا العرض من المالك، للاطلاع فقط"), and changes the offers managers made for their branch (any manager of that branch, so two managers of one branch share them); owners change every offer. Featured lists have no such difference (one list per branch), so they are unchanged. The Team screen (`20261206150000_team_accounts.sql`): owners change a member's name (`set_staff_name`) or email (Edge Function `change-staff-email`: typed twice and a question, then the login moves at once with the admin API, already confirmed and without any session of the member, and a "reset password" link goes to the new address), invite another owner (after a clear question), and delete an account that is already off (Edge Function `delete-staff`: `staff.deleted_at`, the row stays so names stay in history through `staff_names()`, and the login is soft-deleted). Managers change nothing about any account. Nobody turns off or deletes themselves; the last owner who is on is never turned off or deleted. Every change to an account is written in `staff_changes` (`20261208120000_staff_history.sql`: who, by whom, when, before and after), which only owners read.
- **F. Users, privacy, docs (built, 6 Dec 2026):** the Users screen and the two Edge Functions (above); the privacy page keeps its two draft sections until the family approves them; `docs/database-export.md` (pg_dump and the move), `docs/new-branch.md`, `docs/dataspace-api.md`, and the managers' one-page Arabic guide (`docs/manager-guide/`, PDF made with `node scripts/make-guide-pdf.js`).
