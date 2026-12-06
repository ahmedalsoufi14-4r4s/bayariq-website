# Control panel: setup (for Ahmed)

Every step that needs your Supabase login, the database password or the secret key. Run the commands in VS Code's terminal, in the project folder. The Supabase CLI runs with `npx`, so nothing is installed. Never paste a key or password into a chat, an issue or a file other than `.env.secret`.

The plan behind all this is `docs/admin-plan.md`.

In PowerShell, type `npx.cmd` and `npm.cmd` instead of `npx` and `npm` (for example `npx.cmd supabase db push --remote`, `npm.cmd run sync-products`): PowerShell may refuse the `.ps1` versions.

## 1. Turn off public sign-up (dashboard, once)

Supabase dashboard → your project → **Authentication** → **Sign In / Providers** → turn off **Allow new users to sign up** → Save. Logins are by invitation only.

## 2. Create the database (terminal, once, and again after each new migration)

```
npx supabase login
npx supabase link --project-ref umvrwruvwmznbfwejjws
npx supabase db push --remote
```

- `login` opens the browser to sign in to Supabase.
- `link` asks for the **database password** (the one you chose when you created the project; Project Settings → Database can reset it). Type it in the terminal only.
- `db push` lists the migrations in `supabase/migrations/` and asks before applying them. Answer `Y`.

## 3. Upload the products (terminal, after each `npm run products`)

1. Supabase dashboard → **Project Settings** → **API Keys** → **Secret keys**. Copy the key that starts with `sb_secret_` (create one with **Add new secret key** if there is none).
2. Open the file `.env.secret` in the project folder (it is already there and git-ignored). Paste the key right after `SUPABASE_SECRET_KEY=`, with no spaces or quotes, and save:
   ```
   SUPABASE_SECRET_KEY=sb_secret_...
   ```
3. Run:
   ```
   npm run sync-products
   ```
   It uploads about 19 000 products in batches and writes `data/product-sync.json`. Commit that file (or tell Claude to). The build stops whenever `public/data/` and that file differ, so run this after every `npm run products`.

The script never prints the key. To check without uploading (only the public key is needed): `npm run sync-products -- --check`.

## 4. Make yourself the first owner (dashboard, once)

1. **Authentication** → **Users** → **Add user** → **Create new user**: your email, a strong password, tick **Auto Confirm User**.
2. **SQL Editor** → New query, with your email in place of `YOUR-EMAIL`, then **Run**:
   ```sql
   insert into public.staff (user_id, role, display_name)
   select id, 'owner', 'Ahmed' from auth.users where email = 'YOUR-EMAIL';
   ```

Your email is typed only in the dashboard, so it never goes into the public repository.

## 5. Give the live site the Supabase address (GitHub, once)

GitHub → the `bayariq-website` repository → **Settings** → **Secrets and variables** → **Actions** → tab **Variables** → **New repository variable**, twice:

| Name                     | Value                                            |
| ------------------------ | ------------------------------------------------ |
| `VITE_SUPABASE_URL`      | `https://umvrwruvwmznbfwejjws.supabase.co`       |
| `VITE_SUPABASE_ANON_KEY` | `sb_publishable_yr9fGuV7ixYYcigqnuN0VA_NgKuHlJ1` |

Both are public by design (Row Level Security decides what that key may do), which is why they are variables, not secrets.

Optional: to run the upload from GitHub instead of your computer (Actions tab → **Sync products to Supabase** → Run workflow), add the secret key under the **Secrets** tab as `SUPABASE_SECRET_KEY`.

## 6. Password reset links come back to the panel (dashboard, once)

Supabase dashboard → **Authentication** → **URL Configuration**:

- **Site URL**: `https://ahmedalsoufi14-4r4s.github.io/bayariq-website/admin.html`
- **Redirect URLs** → **Add URL**, twice: the same address, and `http://localhost:5173/bayariq-website/admin.html` (the panel on your computer, with `npm run dev`).

"Forgot password" in the panel sends a link to that page, where the person chooses a new password. Supabase only sends people back to addresses on this list.

## 7. Add a branch manager (dashboard, until the users screen in Stage F)

1. **Authentication** → **Users** → **Add user** → **Create new user**: their email and a temporary password, tick **Auto Confirm User**. Give them the password in person; they can change it with "forgot password".
2. **SQL Editor**, with their email, name and branch (`al-mahamid`, `kilo-14`, `al-hamdaniyah` or `al-harazat`):
   ```sql
   insert into public.staff (user_id, role, branch_id, display_name)
   select id, 'manager', 'al-mahamid', 'NAME' from auth.users where email = 'THEIR-EMAIL';
   ```

A manager sees only their branch's orders. To stop someone: `update public.staff set active = false where user_id = (select id from auth.users where email = 'THEIR-EMAIL');`

## The panel

`https://ahmedalsoufi14-4r4s.github.io/bayariq-website/admin.html` (on your computer: `http://localhost:5173/bayariq-website/admin.html`). No page of the shop links to it, and search engines are told not to list it. Keep it open on the branch's computer or phone: new orders appear by themselves, with a short sound (allowed by the browser after the first click on the page).

### Branch settings

The second screen, **إعدادات الفرع** / **Branch settings**: an owner chooses the branch, a manager has their own. Delivery on or off (and the message shown instead, in Arabic and English), the fees and the reach of each delivery zone, the minimum order, the amount from which delivery is free, and the opening hours. **Save** checks the values and tells you what is wrong. What is saved shows on the shop within moments of the next page load, and the database holds every new order to it: a delivery order below the new minimum, from a branch that stopped delivering, or farther than the last zone is refused (the customer sees why). The screen needs the migrations of Stage C (`npx supabase db push --remote`, step 2) first.

### Offers and Featured products

The third and fourth screens, **العروض** / **Offers** and **المنتجات المميزة** / **Featured products**.

- **Offers:** "New offer" asks for the title (Arabic is required, English optional), the details, the first and the last day (the offer shows until the end of the last day, Saudi time), the branches (an owner: all, or chosen ones; a manager: their own), whether it is shown, and its products. There are **no special prices**: an offer lists products at the price the till gives them. To advertise a price, add the POS's own offer item (a name with عرض or "+"), which already carries it. Search the product by name, press "Add", move it up or down, remove it. The list shows each offer as running, scheduled, paused or ended; pausing keeps it without showing it. A manager can change only offers for their own branch alone.
- **Featured products:** the products shown first on a branch's home page (and in the chat), in the order you choose, up to 24. A branch with no list shows the store's default featured products. Cartons and packs (pickup only) cannot be featured. Remove all and save to go back to the default list.
- The shop picks both up the next time a page opens. Both screens need the Stage D migration first (`npx.cmd supabase db push --remote`, step 2).
- **Offer pictures** need one more migration, `20261205170000_offer_images.sql` (also `npx.cmd supabase db push --remote`, answer `Y`): it creates the public bucket `offer-images` and its rules. Without it everything else works, and choosing a picture says the picture could not be saved.

## Products and the price review (Stage E)

The Products screen (hide or show a product in a branch; for owners also the price review) needs `20261205180000_products_review.sql` and a new product sync, in this order:

1. `npx.cmd supabase db push --remote`, answer `Y`. It adds `needs_review` to the products, makes `place_order` refuse a price that is still waiting for the review, and makes the database stamp who decided and when.
2. `npm.cmd run sync-products` (uploads the products with their review mark and writes `data/product-sync.json`).
3. Commit and push `data/product-sync.json`. Until then the deploy stops on purpose (the site's files and the database differ), and the live site stays on the last good version.

A second migration, `20261206100000_carton_one_piece.sql`, goes the same way (`db push`, then `sync-products`, then commit `data/product-sync.json`): the answer "one piece" lifts "pickup only" for a pack whose mark came only from a kept carton count.

What staff decide here is kept by POS code, so it survives the next replacement of the product data.

## Check the database without Supabase (optional)

`supabase/tests/database-check.mjs` runs every migration in PGlite (PostgreSQL in memory) and tries 313 cases (including "every DELETE and UPDATE has a WHERE", which Supabase's safeupdate guard requires): what visitors, managers and owners may and may not do, every refusal of `place_order`, the sync and the 12-month cleanup. PGlite is not a dependency of the site, so it is installed only for the run:

```
npm install --no-save @electric-sql/pglite
node supabase/tests/database-check.mjs
```
