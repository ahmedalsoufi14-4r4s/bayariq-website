# Control panel (admin) plan

A control panel for the store, backed by Supabase (Postgres, Auth, Realtime). The public site keeps working when Supabase is down: it falls back to the static files it uses today, and the WhatsApp order always goes out.

## Principles

- **Security first.** Row Level Security (RLS) on every table. Visitors (the `anon` role) can read only the public settings and can write only through one function, `place_order`. They can never read orders.
- **Portable.** Every table, policy and function is in SQL migration files in `supabase/migrations/`. All data access in the app goes through one module, `src/lib/backend/`. Moving off Supabase means rewriting that module and the auth part, not the pages. `docs/database-export.md` (Stage F) explains `pg_dump` and the move.
- **Customers never download admin code.** The panel is a separate page, `admin.html`, with its own bundle (a third input in `vite.config.js`, like `photo-credits.html`). It has `<meta name="robots" content="noindex, nofollow">` and no link from the shop.
- **No secrets in the repo, the site or the chat.** The site gets only the project URL and the publishable (anon) key, from `.env.local` (git-ignored) and GitHub Actions variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`). Anything that needs the service role key runs inside Supabase (an Edge Function whose secret lives in the Supabase dashboard). Commands that need Ahmed's login or the database password are listed for Ahmed to run.
- **The server checks everything again.** The site's checks are for a friendly message; `place_order` and the panel functions repeat them, because a visitor can call the API directly.

## Roles

| Role    | Who                                 | Sees and changes                                                                                                          |
| ------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `anon`  | every visitor                       | reads public settings (branches, offers, featured, hidden products, review decisions); calls `place_order`. Nothing else. |
| owner   | the family (Ahmed is the first)     | everything, all 4 branches, the users screen, product sync                                                                |
| manager | one per branch, invited by an owner | only their branch: its orders, its settings, its hidden products, its featured products                                   |

Logins are invite-only (email + password); public sign-up is turned off in Supabase Auth. A user with no `staff` row, or with `active = false`, sees nothing (RLS returns no rows), even with a valid login.

Helper functions used by every policy (`security definer`, `stable`): `is_owner()`, `my_branch()` (the manager's branch, null for owners), `can_see_branch(branch_id)`.

## Tables

All in the `public` schema, RLS on, timestamps `timestamptz`.

| Table                  | Columns (main ones)                                                                                                                                                                                                                                                                                                                                                    | Who reads                                        | Who writes                                                    |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------------------- |
| `branches`             | `id` (al-mahamid…), `name_ar/en`, `delivers`, `delivery_off_message_ar/en`, `hours` (jsonb rows like store.json), `opening_hours` (text[]), `zones` (jsonb: maxKm, fee, time_ar/en), `minimum_order`, `free_from`, `updated_at`, `updated_by`                                                                                                                          | anon (public columns), staff                     | owner all; manager own branch, through `save_branch_settings` |
| `staff`                | `user_id` (auth.users), `role` (owner, manager), `branch_id` (null for owners), `display_name`, `active`, `created_at`                                                                                                                                                                                                                                                 | owner all; each user their own row               | owner only (and the `invite-staff` Edge Function)             |
| `products`             | `id` (POS code), `name`, `category`, `unit`, `pickup_only`, `review` (null, price, carton_count), `source` (site-build now, dataspace later), `synced_at`                                                                                                                                                                                                              | staff                                            | owner, through `sync_products`                                |
| `product_prices`       | `product_id`, `branch_id`, `price` (with VAT), `in_stock`                                                                                                                                                                                                                                                                                                              | staff                                            | owner, through `sync_products`                                |
| `product_visibility`   | `product_id`, `branch_id`, `hidden`, `reason`, `updated_by`, `updated_at`                                                                                                                                                                                                                                                                                              | anon (product_id, branch_id, hidden only), staff | owner all; manager own branch                                 |
| `price_reviews`        | `product_id`, `kind` (price, carton_count), `decision` (pending, approved, hidden, fixed), `fixed_name`, `carton_answer` (onePiece, wholePack), `note`, `reviewed_by`, `reviewed_at`                                                                                                                                                                                   | anon (decided rows: decision, fixed_name), staff | owner (managers read only: prices are store-wide)             |
| `offers`               | `id`, `title_ar/en`, `details_ar/en`, `image`, `starts_on`, `ends_on`, `branch_ids` (null = all), `active`, `created_by`, `updated_at`                                                                                                                                                                                                                                 | anon (active and within dates), staff            | owner all; manager only offers for their branch alone         |
| `offer_products`       | `offer_id`, `product_id`, `position`                                                                                                                                                                                                                                                                                                                                   | as offers                                        | as offers                                                     |
| `featured_products`    | `branch_id`, `product_id`, `position`                                                                                                                                                                                                                                                                                                                                  | anon, staff                                      | owner all; manager own branch                                 |
| `orders`               | `id` (uuid), `number` (short, see below), `branch_id`, `mode` (delivery, pickup), `status`, `cancel_reason`, `customer_name`, `customer_phone`, `district`, `preferred_time`, `notes`, `extra_items`, `payment` (cash, card), `change_note` (null = exact), `location_url`, `distance_km`, `subtotal`, `delivery_fee`, `total`, `language`, `created_at`, `updated_at` | owner all; manager own branch. **Never anon.**   | only `place_order` (insert) and `set_order_status` (status)   |
| `order_items`          | `order_id`, `product_id`, `name` (copy at order time), `unit`, `quantity`, `unit_price`, `pickup_only`                                                                                                                                                                                                                                                                 | as orders                                        | only `place_order`                                            |
| `order_status_history` | `order_id`, `from_status`, `to_status`, `reason`, `changed_by`, `changed_at`                                                                                                                                                                                                                                                                                           | as orders                                        | only `set_order_status`                                       |
| `order_rate`           | `phone`, `created_at`                                                                                                                                                                                                                                                                                                                                                  | nobody (only functions)                          | only `place_order`                                            |

**Order number:** the branch's short code and a running number, like `MH-1024` (MH Al Mahamid, K14 Kilo 14, HD Al Hamdaniyah, HZ Al Harazat). Easy to say on the phone. It appears in the WhatsApp message and on the confirmation screen.

**Order data is deleted after 12 months:** a daily `pg_cron` job deletes orders older than 12 months (items and history go with them, `on delete cascade`). The same rule goes on the privacy page (Stage F, marked as a draft for the family).

## Functions

| Function                                          | Called by | Does                                                                                                                                                                                                       |
| ------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `place_order(order jsonb)`                        | anon      | validates, saves, returns `{ number }`. See below.                                                                                                                                                         |
| `get_public_settings()`                           | anon      | one call that returns the branches' settings, active offers with their products, featured products per branch, hidden products per branch, and review decisions. One request on page load instead of five. |
| `set_order_status(order_id, status, reason)`      | staff     | checks the user may see the order's branch and that the step is allowed, updates the order, writes the history row (who and when).                                                                         |
| `save_branch_settings(branch_id, settings jsonb)` | staff     | checks the branch, checks the values (fees ≥ 0, zones in order, minimum ≤ free-from), saves, stamps who and when.                                                                                          |
| `sync_products(products jsonb)`                   | owner     | upserts `products` and `product_prices` from the site's own product files (a button in the panel that reads `public/data/`). This is the place the DataSpace ERP sync replaces later.                      |
| `delete_old_orders()`                             | pg_cron   | the 12-month cleanup.                                                                                                                                                                                      |

### `place_order` checks

1. Honeypot: the hidden `website` field must be empty (bots fill it). If not, the call is refused with the same generic error as other failures.
2. Branch exists and is active. Delivery only from a branch with `delivers = true`.
3. Phone: a Saudi mobile, stored as `9665XXXXXXXX` (accepts `05…`, `5…`, `+9665…`, `009665…`, Arabic digits).
4. Name 1 to 60 characters; district, time and notes have length limits.
5. 1 to 100 lines; every product exists, is sold by that branch (`in_stock` and a price), and is not hidden there. Quantity: whole number 1 to 99 (or 0.25 to 50 for products sold by the kilo).
6. No pickup-only product in a delivery order.
7. Payment is cash or card; the change note is one of 50, 100, 200, 500 and larger than the total, or "exact".
8. Delivery: subtotal at least the branch's minimum; the fee from the branch's zones (free from `free_from`).
9. Rate limit: at most 3 orders per phone in 10 minutes and 10 per day, and at most 60 orders per branch in 10 minutes (a flood stops there, real traffic never gets near).
10. Prices and the total are computed in the database from `product_prices`, not taken from the browser. The browser's total is only shown to the customer.

The same rules (except the database lookups) are in `src/lib/orderValidation.js`, with unit tests, so the site can show a clear message before sending.

## Order status flow

```
new → preparing → out_for_delivery (delivery) → delivered
               → ready_for_pickup (pickup)   → picked_up
any step before the last → cancelled (reason required)
```

The allowed steps are one table in SQL (checked by `set_order_status`) and the same table in `src/lib/orderStatus.js` (with tests) for the panel's buttons. Colours on the panel always come with an icon and a word (CLAUDE.md: colour never carries meaning alone).

## The backend module (`src/lib/backend/`)

- `config.js`: reads `import.meta.env.VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`; `isBackendConfigured()`.
- `public.js` (the shop): `placeOrder(order)` and `getPublicSettings()`, with plain `fetch` to `/rest/v1/rpc/…` and a timeout. **The shop does not load the Supabase library**, so the shop's bundle stays small.
- `admin.js` (the panel only): sign in and out, current user and role, orders (list, filter, live updates, set status), branch settings, offers, featured, visibility, reviews, staff, product sync. Uses `@supabase/supabase-js` (needs Ahmed's OK: it is a new dependency, and Realtime is hard to do by hand).
- `mock.js`: the same functions in memory, chosen when the site is built with `VITE_BACKEND=mock`. The Playwright tests use it, because there is no Docker here for `supabase start`.
- Pure helpers with unit tests: `orderValidation.js`, `orderStatus.js`, `orderNumber.js` (format and parse), `publicSettings.js` (merges the runtime settings over the static `store.json`, `offers.json` and featured list; a missing or broken answer leaves the static values).

## How the public site changes

- **Order form:** a required phone field (the database needs it; WhatsApp does not tell us the number), and a hidden honeypot field.
- **Send order:** the site calls `place_order` (up to 6 seconds), then opens WhatsApp with the order number in the message, then shows a confirmation screen with the number. If Supabase is down or not configured, the WhatsApp message still goes out without a number (no sale is lost). If `place_order` refuses the order (for example an item the branch no longer sells), the customer sees why and can fix it. WhatsApp is opened in a way the browser does not block after the wait (a window opened at the tap, then sent to the link).
- **Runtime settings:** on load the site calls `get_public_settings()` once, without blocking the page, and applies it: branch delivery on or off with its message, hours, fees, minimum and free-delivery, offers, featured products per branch, hidden products per branch, and review decisions. Until it answers, or when it fails, the current static values are used. `index.html` gets a `preconnect` to the Supabase URL.
- **Price-check products:** today they are left out of the build. They will be built with a `review` flag and hidden by the site unless the database says "approved" or "fixed" (with the fixed name). Without the database they stay hidden, as now.

## Panel screens (`admin.html`)

Arabic first, RTL, English toggle (texts in `src/i18n/` under `admin`), works on a phone. The site's colours and font, calmer: white surfaces, green header, red only for the main action and new orders; tables on desktop, cards on phones.

1. **Login:** email and password. "Forgot password" sends a reset link.
2. **Orders (home):** live list, new orders appear without refresh, with a short sound (Web Audio, no file; switchable) and a badge with the count of new orders (also in the tab title). Filters: branch (owners only), status, date range. Each order opens its details: items, total, customer, phone (tap to call or WhatsApp), delivery or pickup, location link, notes, payment and change, history. Buttons for the next allowed step; cancel asks for a reason.
3. **Branch settings:** delivery on or off, the message shown when off (ar/en), hours, delivery zones and fees, minimum order, free-delivery threshold. Managers see only their branch.
4. **Offers:** list, create, edit: titles and details (ar/en), start and end dates, branches, picture path, products (search and pick). **Featured:** per branch, search and order; pickup-only products cannot be picked.
5. **Products:** search; per branch "shown" or "hidden". **Price review:** the queue from `price-check.md` (carton counts and price checks), each with approve, hide, or fix (name, or the carton answer). Owners can download the decisions as JSON for `data/checked-*.json`, so the next `npm run products` keeps them.
6. **Users (owners only):** list, invite a manager (email, name, branch), change the branch, disable or enable. Inviting and disabling need the service role, so they run in the `invite-staff` and `set-staff-active` Edge Functions, which check that the caller is an owner. The key is a Supabase secret, never in the repo.

## Later: DataSpace ERP sync (not built now)

`products` and `product_prices` are the place the ERP fills. The plan for then: a scheduled Edge Function `sync-dataspace` that calls the ERP API with a key stored as a Supabase secret, maps the items to `products` / `product_prices` (with `source = 'dataspace'`), and records each run in a `sync_runs` table. The site would then read prices from the database instead of `public/data/`. Nothing of this is built now; `sync_products` (Stage E) has the same shape, so the move is small.

## Stages

Each stage: lint, format:check, build, `npm test`, `npm run check` green, then commit and push, and a 5-line report. Anything needed from Ahmed goes into `NEEDS_FROM_AHMED.md`.

- **A. Database and backend module:** migrations (tables, RLS, helpers, `place_order`, `set_order_status`, `get_public_settings`, cleanup job), seed of the 4 branches from `store.json`, `supabase/config.toml` (sign-up off), `.env.local`, GitHub Actions variables, `src/lib/backend/` (public, mock, config), `orderValidation.js`, `orderStatus.js`, `orderNumber.js` with unit tests. Playwright builds into its own folder with the mock backend, and the deploy job builds the real site separately.
- **B. Orders:** phone and honeypot fields, save then WhatsApp with the number, confirmation screen; `admin.html` with login and the live orders screen (list, filters, details, status, sound, badge). Playwright tests for both against the mock.
- **C. Branch settings:** the screen, `save_branch_settings`, the site reads them at runtime with the static fallback.
- **D. Offers and featured:** the screens, the site reads them at runtime with the static fallback.
- **E. Products:** `sync_products` and its button, hide and show per branch, the price review queue, review-flagged products in the build, runtime hiding and decisions.
- **F. Users, privacy, docs:** the users screen and the two Edge Functions, the privacy page (order data: what, why, who, 12 months; marked as a draft), `docs/admin-setup.md` (every command for Ahmed) and `docs/database-export.md` (pg_dump and the move).

## Commands for Ahmed (also in docs/admin-setup.md)

Run in the project folder; the Supabase CLI runs with `npx`, so nothing is installed.

```
npx supabase login
npx supabase link --project-ref umvrwruvwmznbfwejjws   (asks for the database password)
npx supabase db push                                    (applies supabase/migrations)
npx supabase config push                                (sign-up off, redirect URLs)
npx supabase functions deploy invite-staff              (Stage F)
npx supabase functions deploy set-staff-active          (Stage F)
```

**First owner:** in the Supabase dashboard, Authentication → Users → Add user (your email, a password, "Auto confirm"), then SQL Editor:

```sql
insert into staff (user_id, role, display_name)
select id, 'owner', 'Ahmed' from auth.users where email = 'YOUR-EMAIL';
```

The email is typed only in the dashboard, so it never goes into the public repository.
