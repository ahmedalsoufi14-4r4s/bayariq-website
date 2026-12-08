# Exporting the database and moving it (for Ahmed)

The whole database is plain PostgreSQL. Its shape (tables, rules, functions) is already in the repository, in `supabase/migrations/`. A backup only has to add the **data**: orders, branch settings, offers, featured lists, hidden products, review answers and staff. The products and prices do not need a backup: `npm run sync-products` uploads them again from `public/data/` at any time.

Commands are for PowerShell in VS Code's terminal, in the project folder. Each one asks for the **database password** in the terminal. Never paste it into a chat or a file.

## 1. Get the connection address (dashboard, once)

Supabase dashboard → your project → **Connect** (top of the page) → **Session pooler** → copy the address. It looks like this, with the region of your project:

```
postgresql://postgres.umvrwruvwmznbfwejjws:[YOUR-PASSWORD]@aws-0-REGION.pooler.supabase.com:5432/postgres
```

Remove `:[YOUR-PASSWORD]` from it, so the password is never in your command history. Below it is written as `$db`:

```powershell
$db = "postgresql://postgres.umvrwruvwmznbfwejjws@aws-0-REGION.pooler.supabase.com:5432/postgres"
```

## 2. Install the PostgreSQL tools (once)

`pg_dump` and `psql` come with PostgreSQL. Install the **PostgreSQL 17 command line tools** (postgresql.org → Download → Windows; in the installer, only "Command Line Tools" is needed). `pg_dump` must be the same major version as the database or newer; Project Settings → Infrastructure shows the database's version.

Check: `pg_dump --version`.

## 3. Make a backup

```powershell
New-Item -ItemType Directory -Force backup
pg_dump $db --schema=public --data-only --no-owner --no-privileges --exclude-table-data=public.product_import_rows -f backup\data.sql
pg_dump $db --schema=public --schema-only --no-owner --no-privileges -f backup\schema.sql
pg_dump $db --table=auth.users --table=auth.identities --data-only --no-owner --no-privileges -f backup\logins.sql
```

- `data.sql` is everything the staff and the customers made. `schema.sql` is the same as `supabase/migrations/`, kept as a check.
- `logins.sql` holds the staff's logins (emails and **hashed** passwords, never the passwords themselves). Without it, the staff are invited again after a move.
- The `backup` folder is git-ignored. Keep it somewhere safe (it holds customers' names and phone numbers): an encrypted drive, never a public place.

The offer pictures are files, not rows. Dashboard → **Storage** → `offer-images` → download the folders, or in the terminal (asks for your Supabase login, not the password):

```powershell
npx.cmd supabase storage cp -r ss:///offer-images backup\offer-images --experimental
```

A backup once a month is enough for this shop (Supabase also keeps its own daily backups for a few days on paid plans).

## 4. Restore it into a new Supabase project

1. Create the new project and link the folder to it: `npx.cmd supabase link --project-ref NEW-REF` (it asks for the new project's database password).
2. Create the tables and rules: `npx.cmd supabase db push --remote`, answer `Y`.
3. The data (the new project's address as `$newDb`, made the same way as in step 1). The migrations already made the four branches, so they go first, to come back with their saved settings. "replica" loads the rows exactly as they were: the database does not stamp the review answers again or check the links between tables while loading.
   ```powershell
   psql $newDb -c "delete from public.branches where true"
   psql $newDb -c "set session_replication_role = replica" -f backup\logins.sql -f backup\data.sql
   ```
   Then compare the number of orders (Table Editor → orders) with the old project.
4. Upload the products: put the new address and keys in `.env.local` and `.env.secret`, then `npm.cmd run sync-products`, and commit `data/product-sync.json`.
5. Upload the offer pictures again (Storage → `offer-images` → upload the folders as they were).
6. Everything else in `docs/admin-setup.md` (sign-up off, redirect URLs, the invite email, the Edge Functions and their secret, SMTP) is set again for the new project, and the GitHub Actions variables get the new address and publishable key.

## 5. Moving off Supabase

Everything the site and the panel do goes through `src/lib/backend/`, so a move means rewriting that folder, not the pages. What is specific to Supabase:

| Part                                                                     | Where                                                 | On another host                                                                                                     |
| ------------------------------------------------------------------------ | ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Logins (`auth.users`, `auth.uid()`)                                      | every row rule and function                           | any login service that gives the database the user's id; `auth.uid()` becomes a function that reads it              |
| The roles `anon`, `authenticated`                                        | the grants at the end of each migration               | create them, or replace them with your own API that calls the same functions                                        |
| The REST API (PostgREST)                                                 | `src/lib/backend/rest.js`, `adminSupabase.js`         | PostgREST itself runs anywhere; or a small server calling the same SQL functions                                    |
| Live orders (Realtime)                                                   | `watchOrders` in `adminSupabase.js`                   | polling every 20 seconds is enough for one shop                                                                     |
| Offer pictures (Storage)                                                 | `20261205170000_offer_images.sql`, `uploadOfferImage` | any file storage with public read; the rules (owner or the branch's own folder, WebP or JPEG, 2 MB) move to the API |
| Invites, email changes, turning off and deleting logins (Edge Functions) | `supabase/functions/`                                 | the logic is plain JavaScript (`_shared/staffActions.js`); only `serve.js` and the login service calls change       |
| Nightly cleanup (`pg_cron`)                                              | `delete_old_orders()`                                 | any scheduler that runs `select public.delete_old_orders()` once a day                                              |

The data itself (`data.sql`) loads into any PostgreSQL 15 or newer as it is.
