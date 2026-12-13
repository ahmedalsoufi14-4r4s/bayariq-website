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

## 7. Add a branch manager by hand (only if the Team screen cannot be used)

Normally an owner invites managers in the panel's **الفريق** (Users) screen, below. By hand, in the dashboard:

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

On 6 Dec 2026 the carton questions stopped hiding products (only the 168 flagged prices wait hidden): the 86 whose price leans to one piece show the one-piece name, the others keep the count. That changed the data, so `npm.cmd run sync-products` and a commit of `data/product-sync.json` are needed once more (no migration for it).

## Users (Stage F)

The **الفريق** (Users) screen, owners only: invite a branch manager by email (name, email, branch), see who is on, who is invited and has not signed in yet, and who is off, move a manager to another branch, and turn a login off or on (never your own, never the last owner). Inviting and turning off need the secret key, so they run in two **Edge Functions** on Supabase (`supabase/functions/invite-staff` and `set-staff-active`); the panel never sees the key.

Do these once, in this order, in PowerShell in the project folder:

1. **The database part** (`20261206120000_staff_users.sql`): `npx.cmd supabase db push --remote`, answer `Y`.
2. **Give the functions the secret key**, straight from `.env.secret` (the key never appears on screen or in a chat; Supabase does not accept names that start with `SUPABASE_`, hence `STAFF_SECRET_KEY`):
   ```powershell
   (Get-Content .env.secret | Select-String '^SUPABASE_SECRET_KEY=').Line -replace '^SUPABASE_SECRET_KEY=', 'STAFF_SECRET_KEY=' | Set-Content -Encoding ascii .env.functions
   npx.cmd supabase secrets set --env-file .env.functions
   Remove-Item .env.functions
   ```
   `npx.cmd supabase secrets list` then shows `STAFF_SECRET_KEY` (only a fingerprint of it, never the key).
3. **Deploy the two functions:**
   ```powershell
   npx.cmd supabase functions deploy invite-staff --no-verify-jwt
   npx.cmd supabase functions deploy set-staff-active --no-verify-jwt
   ```
   `--no-verify-jwt` is on purpose (also in `supabase/config.toml`): the functions check the login themselves, through the database, which refuses anyone who is not an owner. If the deploy says it needs Docker, add `--use-api` to each line.
4. **The invite email in Arabic** (dashboard): **Authentication** → **Emails** → **Templates** → **Invite user**. Subject: `دعوة إلى لوحة أسواق بيارق الخير`. Body: everything in `supabase/templates/invite.html` below the first comment. **Save**. The link in it leads to `admin.html` (the Site URL and Redirect URLs of step 6), where the manager chooses a password.
5. **An email sender** (dashboard, needed before the first real invite): Supabase's own sender delivers only to the addresses of your Supabase team, and only a few emails an hour. For managers' emails (and "forgot password"), **Authentication** → **Emails** → **SMTP Settings** → turn on **Custom SMTP** with the store's email account or an email service (Gmail with an app password, Brevo, Resend…): host, port, user and password go only into that dashboard form. Sender name: `أسواق بيارق الخير`.
6. **Try it:** sign in as owner → **الفريق** → **دعوة مدير فرع** with a second email of yours. The email arrives in Arabic; its button opens the panel, which asks for a password ("أهلًا بك! اختر كلمة المرور"), then shows only that branch. Then turn it off in **الفريق**: signing in with it says the account is off.

Until steps 2 and 3 are done, inviting and turning off say "خدمة الدعوات لم تُجهَّز بعد"; the list and moving a manager work after step 1.

## Team, second part (8 Dec 2026)

Owners can now change a member's name or email, invite another owner, and delete an account that is already off (its name stays on old orders and offers). Managers change nothing about any account; they can still use "forgot password". Offers now belong to who made them: a manager only sees an owner's offer ("هذا العرض من المالك، للاطلاع فقط"), and changes the offers managers made for their branch (any manager of that branch); owners change every offer. Every change to an account (added, name, email, branch, off, on, deleted) is written in the staff history (`staff_changes`: who, by whom, when, before and after), which only owners can read.

Do these once, in this order, in PowerShell in the project folder (the secret of step 2 above is already set, nothing new to paste):

1. **The database part** (`20261206140000_offer_creators.sql`, `20261206150000_team_accounts.sql` and `20261208120000_staff_history.sql`): `npx.cmd supabase db push --remote`, answer `Y`. First, because the functions ask the database for the kind of account and write the history.
2. **The four functions** (the first two again, because their shared code changed):
   ```powershell
   npx.cmd supabase functions deploy invite-staff --no-verify-jwt
   npx.cmd supabase functions deploy set-staff-active --no-verify-jwt
   npx.cmd supabase functions deploy delete-staff --no-verify-jwt
   npx.cmd supabase functions deploy change-staff-email --no-verify-jwt
   ```
   If it says it needs Docker, add `--use-api` to each line.
3. **The "Reset password" email in Arabic** (dashboard): **Authentication** → **Emails** → **Templates** → **Reset password**. Subject: `استعادة كلمة المرور - أسواق بيارق الخير`. Body: everything in `supabase/templates/recovery.html` below the first comment. **Save**. The same email serves "forgot password" and an email moved by an owner. It greets the person by the name typed in their invite (a later name change in **الفريق** does not change it).
4. **Try changing an email** with your test manager: **الفريق** → **تغيير البريد** → type a third email of yours twice → **نعم، انقل الحساب**. The login moves at once: the old email no longer signs in. The new address gets the "Reset password" email of step 3 (through the store's email sender); its link opens the panel to choose a password.
5. **Try deleting**: **إيقاف** the test manager, then **حذف** → **نعم، احذفه نهائيًا**. Signing in with it is refused, and it is listed under **الحسابات المحذوفة (1)** at the bottom.

Delete accounts only in **الفريق**, never in the dashboard (Authentication → Users → Delete): the dashboard removes the login completely, and the person's name disappears from the history of their orders and offers.

How it works: `change-staff-email` first asks the database, with the owner's own login, whether this member's email may change to that address (owners only; not yourself, not someone who has not signed in yet, not an address already used). Then it sets the new email with Supabase's admin API (the secret key, never sent anywhere), already confirmed, without ever signing in as the member; then the database writes the history row (`record_staff_email_change`, only when the login really has the new email); then it sends the "Reset password" link to the new address. Nothing waits for the old address, so "Secure email change" and the email-change templates are not needed. Deleting marks the staff row deleted (the row stays for history) and closes the login with Supabase's soft delete.

## Delivery drivers, payments and tracking (13 Dec 2026)

Each branch can have a delivery driver (مندوب التوصيل). The driver signs in on `driver.html`, a small screen of its own for the phone (it can be added to the home screen like an app), and sees only the delivery orders of their branch that were given to them. A new delivery order goes by itself to the branch's driver who is on; with no driver, the manager sees "بلا مندوب" on the order. The driver presses **استلمت من الفرع**, then **تم التسليم** (the payment is always recorded: cash or card, and the amount) or **تعذّر التسليم** (with a reason; the order goes back to the manager, who returns it to preparing or cancels it). Once an order is finished the driver no longer sees the customer's name, phone, location or notes. The Orders screen starts with the card **مدفوعات اليوم** (right under the title, above the order list): the day's cash and card, each driver's cash that has not reached the branch yet with **تم التسليم للفرع**, and under **التفاصيل** each branch and what was handed over (owners can pick another day). Customers get a tracking link in the WhatsApp message and on the confirmation (`#/track/<number>?k=<key>`): it shows only the status, the number, the branch and the time.

Do these once, in this order, in PowerShell in the project folder:

1. **The database part** (`20261213120000_drivers.sql`): `npx.cmd supabase db push --remote`, answer `Y`.
2. **The four functions again** (their shared code now knows drivers and `driver.html`):
   ```powershell
   npx.cmd supabase functions deploy invite-staff --no-verify-jwt
   npx.cmd supabase functions deploy set-staff-active --no-verify-jwt
   npx.cmd supabase functions deploy delete-staff --no-verify-jwt
   npx.cmd supabase functions deploy change-staff-email --no-verify-jwt
   ```
   If it says it needs Docker, add `--use-api` to each line.
3. **The drivers' screen as a place to come back to** (dashboard): **Authentication** → **URL Configuration** → **Redirect URLs** → **Add URL**, twice: `https://ahmedalsoufi14-4r4s.github.io/bayariq-website/driver.html` and `http://localhost:5173/bayariq-website/driver.html`. Without it a driver's invite link and "forgot password" would open the panel instead.
4. **Add a driver** (panel): **الفريق** → **دعوة شخص جديد** → **مندوب توصيل**, a name like "مندوب المحاميد", the email and the branch. The driver opens the invite on their phone, chooses a password, and the drivers' screen opens; then **Add to home screen** in the browser's menu.
5. **Try it**: send a delivery order from the shop for that branch. It appears on the driver's screen within 10 seconds with a sound (after the first tap on the screen). Press **استلمت من الفرع** and open the tracking link from the WhatsApp message: it says **في الطريق إليك**. Then **تم التسليم**, and look at **مدفوعات اليوم** on the Orders screen.

Al Harazat does not deliver yet, so a driver made for it gets no orders until delivery is switched on there. One driver per branch is the plan; if a branch has two who are on, the orders go to the one made first. Turning a driver off (**إيقاف**) takes their orders away at once, and the orders still open go to nobody until another driver of that branch is on (the manager sees the warning).

## Backups, new branches, the DataSpace API

- `docs/database-export.md`: a backup with `pg_dump`, and moving the database.
- `docs/new-branch.md`: adding a fifth branch.
- `docs/dataspace-api.md`: replacing the stock reports with the DataSpace API.
- `docs/manager-guide/manager-guide-ar.pdf`: the one-page Arabic guide to send the branch managers (made from `guide-ar.html` with `node scripts/make-guide-pdf.js`).

## Check the database without Supabase (optional)

`supabase/tests/database-check.mjs` runs every migration in PGlite (PostgreSQL in memory) and tries 557 cases (including "every DELETE and UPDATE has a WHERE", which Supabase's safeupdate guard requires): what visitors, drivers, managers and owners may and may not do, every refusal of `place_order`, the sync and the 12-month cleanup. PGlite is not a dependency of the site, so it is installed only for the run:

```
npm install --no-save @electric-sql/pglite
node supabase/tests/database-check.mjs
```
