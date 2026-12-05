-- The control panel's database: tables, the staff roles, and Row Level Security (RLS).
-- See docs/admin-plan.md. Plain PostgreSQL apart from three Supabase things: the auth.users table
-- and auth.uid() (who is logged in), and the roles anon (every visitor) and authenticated (a
-- logged-in user). Applied with `npx supabase db push`.
--
-- Rule of the house: RLS is on for every table. A table with RLS and no policy for a role is
-- closed to that role. Orders are written only by functions (place_order, set_order_status).

------------------------------------------------------------------------------------------------
-- Branches and their settings (the public site reads them at runtime; store.json is the fallback)
------------------------------------------------------------------------------------------------
create table public.branches (
  id text primary key,
  -- The start of this branch's order numbers: MH-1024.
  order_code text not null unique check (order_code ~ '^[A-Z0-9]{1,4}$'),
  name_ar text not null,
  name_en text not null,
  district_ar text not null,
  district_en text not null,
  active boolean not null default true,
  delivers boolean not null default false,
  delivery_off_message_ar text not null default '',
  delivery_off_message_en text not null default '',
  -- Like "hours" in store.json: [{ days_ar, days_en, time_ar, time_en }].
  hours jsonb not null default '[]'::jsonb,
  -- Like "openingHours" in store.json, for search engines: {"Mo-Su 00:00-23:59"}.
  opening_hours text[] not null default '{}',
  -- Like "delivery.zones" in store.json: [{ maxKm, fee, time_ar, time_en }], nearest first.
  zones jsonb not null default '[]'::jsonb,
  minimum_order numeric not null default 0 check (minimum_order >= 0),
  free_from numeric check (free_from >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

------------------------------------------------------------------------------------------------
-- Staff: who may use the panel. Owners see every branch, a manager only their own.
------------------------------------------------------------------------------------------------
create table public.staff (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'manager')),
  branch_id text references public.branches (id),
  display_name text not null default '',
  active boolean not null default true,
  created_at timestamptz not null default now(),
  check (
    (role = 'owner' and branch_id is null)
    or (role = 'manager' and branch_id is not null)
  )
);

-- The helpers every policy uses. "security definer" lets them read staff even though staff has
-- RLS; "set search_path = ''" makes every name inside them exact (no lookalike tables).
create function public.is_staff() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.staff where user_id = (select auth.uid()) and active
  )
$$;

create function public.is_owner() returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.staff
    where user_id = (select auth.uid()) and active and role = 'owner'
  )
$$;

-- The branch of the logged-in manager; null for owners and everyone else.
create function public.my_branch() returns text
language sql stable security definer set search_path = ''
as $$
  select branch_id from public.staff
  where user_id = (select auth.uid()) and active and role = 'manager'
$$;

create function public.can_see_branch(p_branch_id text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_owner()
    or (p_branch_id is not null and p_branch_id = public.my_branch())
$$;

------------------------------------------------------------------------------------------------
-- Products, prices and stock: ONE replaceable source (see "Product data source" in CLAUDE.md).
-- Today they come from the stock reports, uploaded by `npm run sync-products`; later from the
-- DataSpace API. Every row records the source and the version it came from. A sync replaces
-- these tables completely; nothing else in the database points at them.
------------------------------------------------------------------------------------------------
create table public.product_sync_runs (
  id bigint generated always as identity primary key,
  source text not null,
  version text not null,
  data_hash text not null check (data_hash ~ '^[0-9a-f]{64}$'),
  product_count integer not null check (product_count >= 0),
  status text not null default 'uploading' check (status in ('uploading', 'done')),
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

-- The rows of a sync while they are being uploaded in batches; finish_product_sync then swaps
-- them in, in one transaction, so orders never see half a sync.
create table public.product_import_rows (
  sync_id bigint not null references public.product_sync_runs (id) on delete cascade,
  pos_code text not null,
  name text not null,
  category text not null,
  unit text not null,
  pickup_only boolean not null,
  -- { "al-mahamid": 16.5, ... }: only the branches that sell it.
  prices jsonb not null,
  primary key (sync_id, pos_code)
);

create table public.products (
  -- The POS item code. When the POS uses one code for two products, the second is "code-2".
  pos_code text primary key,
  name text not null,
  category text not null,
  unit text not null,
  pickup_only boolean not null default false,
  source text not null,
  source_version text not null,
  sync_id bigint references public.product_sync_runs (id) on delete set null,
  synced_at timestamptz not null default now()
);

create table public.product_prices (
  pos_code text not null references public.products (pos_code) on delete cascade,
  branch_id text not null references public.branches (id) on delete cascade,
  -- With 15% VAT, as the POS gives it.
  price numeric not null check (price > 0),
  in_stock boolean not null default true,
  source text not null,
  source_version text not null,
  primary key (pos_code, branch_id)
);

------------------------------------------------------------------------------------------------
-- What staff decide about products. Always keyed by the POS code, never by a row id, and with
-- no foreign key to products, so it survives a full replacement of the product data. Codes that
-- no longer exist are listed in the view orphan_overrides, for review; nothing deletes them.
------------------------------------------------------------------------------------------------
create table public.hidden_products (
  pos_code text not null,
  branch_id text not null references public.branches (id) on delete cascade,
  reason text not null default '',
  hidden_by uuid references auth.users (id) on delete set null,
  hidden_at timestamptz not null default now(),
  primary key (pos_code, branch_id)
);

create table public.featured_products (
  branch_id text not null references public.branches (id) on delete cascade,
  pos_code text not null,
  position integer not null default 0,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (branch_id, pos_code)
);

create table public.offers (
  id uuid primary key default gen_random_uuid(),
  title_ar text not null check (char_length(title_ar) between 1 and 120),
  title_en text not null default '' check (char_length(title_en) <= 120),
  details_ar text not null default '' check (char_length(details_ar) <= 500),
  details_en text not null default '' check (char_length(details_en) <= 500),
  image text,
  starts_on date not null,
  ends_on date not null,
  -- null = every branch.
  branch_ids text[],
  active boolean not null default true,
  created_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);

-- The products of an offer. No offer prices: the price is the POS's own (an offer item of the POS,
-- with عرض or "+" in its name, already carries its offer price), so totals match the till.
create table public.offer_items (
  offer_id uuid not null references public.offers (id) on delete cascade,
  pos_code text not null,
  position integer not null default 0,
  primary key (offer_id, pos_code)
);

-- The price-check review (price-check.md) and the name and carton-count fixes. Kept simple: the
-- data it checks is temporary.
create table public.product_reviews (
  pos_code text primary key,
  kind text not null check (kind in ('price', 'carton_count', 'name')),
  decision text not null default 'pending'
    check (decision in ('pending', 'approved', 'hidden', 'fixed')),
  fixed_name text check (char_length(fixed_name) between 1 and 200),
  carton_answer text check (carton_answer in ('onePiece', 'wholePack')),
  note text not null default '' check (char_length(note) <= 500),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz
);

------------------------------------------------------------------------------------------------
-- Orders. Created only by place_order, changed only by set_order_status.
------------------------------------------------------------------------------------------------
create sequence public.order_number_seq start 1001;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique,
  branch_id text not null references public.branches (id),
  mode text not null check (mode in ('delivery', 'pickup')),
  status text not null default 'new' check (status in (
    'new', 'preparing', 'out_for_delivery', 'ready_for_pickup', 'delivered', 'picked_up',
    'cancelled'
  )),
  cancel_reason text,
  customer_name text not null,
  -- Always 9665XXXXXXXX.
  customer_phone text not null check (customer_phone ~ '^9665[0-9]{8}$'),
  district text,
  preferred_time text,
  notes text,
  -- What the customer wrote in the box for products that are not listed.
  extra_items text,
  payment text not null check (payment in ('cash', 'card')),
  -- The note the customer needs change from (50, 100, 200, 500); null = card or exact amount.
  change_note integer,
  location_url text,
  distance_km numeric,
  subtotal numeric not null,
  -- null = the branch confirms it (no location shared); 0 = free or pickup.
  delivery_fee numeric,
  total numeric not null,
  language text not null default 'ar' check (language in ('ar', 'en')),
  -- The product data that priced this order.
  product_source text,
  product_version text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index orders_branch_created on public.orders (branch_id, created_at desc);
create index orders_phone_created on public.orders (customer_phone, created_at desc);

create table public.order_items (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  pos_code text not null,
  -- A copy at the time of the order, so it stays right after the product data is replaced.
  name text not null,
  unit text not null,
  quantity integer not null check (quantity between 1 and 99),
  unit_price numeric not null,
  line_total numeric not null,
  pickup_only boolean not null default false
);
create index order_items_order on public.order_items (order_id);

create table public.order_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.orders (id) on delete cascade,
  from_status text,
  to_status text not null,
  reason text,
  -- null = the customer (the order was placed).
  changed_by uuid references auth.users (id) on delete set null,
  changed_at timestamptz not null default now()
);
create index order_status_history_order on public.order_status_history (order_id);

------------------------------------------------------------------------------------------------
-- Overrides whose POS code is not in the current product data (after a replacement).
------------------------------------------------------------------------------------------------
create view public.orphan_overrides with (security_invoker = true) as
  select 'hidden' as kind, h.pos_code, h.branch_id from public.hidden_products h
  where not exists (select 1 from public.products p where p.pos_code = h.pos_code)
  union all
  select 'featured', f.pos_code, f.branch_id from public.featured_products f
  where not exists (select 1 from public.products p where p.pos_code = f.pos_code)
  union all
  select 'offer', i.pos_code, null from public.offer_items i
  where not exists (select 1 from public.products p where p.pos_code = i.pos_code)
  union all
  select 'review', r.pos_code, null from public.product_reviews r
  where not exists (select 1 from public.products p where p.pos_code = r.pos_code);

------------------------------------------------------------------------------------------------
-- Row Level Security
------------------------------------------------------------------------------------------------
alter table public.branches enable row level security;
alter table public.staff enable row level security;
alter table public.product_sync_runs enable row level security;
alter table public.product_import_rows enable row level security;
alter table public.products enable row level security;
alter table public.product_prices enable row level security;
alter table public.hidden_products enable row level security;
alter table public.featured_products enable row level security;
alter table public.offers enable row level security;
alter table public.offer_items enable row level security;
alter table public.product_reviews enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_status_history enable row level security;

-- Branches: public facts (names, hours, fees). Changed through save_branch_settings (Stage C).
create policy "Everyone reads branches" on public.branches
  for select to anon, authenticated using (true);

-- Staff: each user reads their own row; owners read all. Changed by owners (Stage F).
create policy "Staff read their own row, owners all" on public.staff
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_owner()));

-- Product data: staff read it. Only the sync (service role, which skips RLS) writes it.
create policy "Staff read sync runs" on public.product_sync_runs
  for select to authenticated using ((select public.is_staff()));
create policy "Staff read products" on public.products
  for select to authenticated using ((select public.is_staff()));
create policy "Staff read prices" on public.product_prices
  for select to authenticated using ((select public.is_staff()));
-- product_import_rows: no policy at all, only the sync touches it.

-- Hidden and featured products: public (the site applies them); staff change their branches.
create policy "Everyone reads hidden products" on public.hidden_products
  for select to anon, authenticated using (true);
create policy "Staff hide products in their branches" on public.hidden_products
  for insert to authenticated with check ((select public.can_see_branch(branch_id)));
create policy "Staff change hidden products in their branches" on public.hidden_products
  for update to authenticated
  using ((select public.can_see_branch(branch_id)))
  with check ((select public.can_see_branch(branch_id)));
create policy "Staff show products in their branches again" on public.hidden_products
  for delete to authenticated using ((select public.can_see_branch(branch_id)));

create policy "Everyone reads featured products" on public.featured_products
  for select to anon, authenticated using (true);
create policy "Staff add featured products in their branches" on public.featured_products
  for insert to authenticated with check ((select public.can_see_branch(branch_id)));
create policy "Staff change featured products in their branches" on public.featured_products
  for update to authenticated
  using ((select public.can_see_branch(branch_id)))
  with check ((select public.can_see_branch(branch_id)));
create policy "Staff remove featured products in their branches" on public.featured_products
  for delete to authenticated using ((select public.can_see_branch(branch_id)));

-- Offers: visitors read the running ones (Saudi date); staff read all. Owners change any offer,
-- a manager only offers for their own branch alone.
create policy "Everyone reads running offers, staff all" on public.offers
  for select to anon, authenticated
  using (
    (select public.is_staff())
    or (active and (now() at time zone 'Asia/Riyadh')::date between starts_on and ends_on)
  );
create policy "Staff add offers" on public.offers
  for insert to authenticated
  with check (
    (select public.is_owner()) or branch_ids = array[(select public.my_branch())]
  );
create policy "Staff change offers" on public.offers
  for update to authenticated
  using ((select public.is_owner()) or branch_ids = array[(select public.my_branch())])
  with check ((select public.is_owner()) or branch_ids = array[(select public.my_branch())]);
create policy "Staff delete offers" on public.offers
  for delete to authenticated
  using ((select public.is_owner()) or branch_ids = array[(select public.my_branch())]);

-- Offer items follow their offer (the subquery on offers applies the offers policies).
create policy "Offer items follow their offer" on public.offer_items
  for select to anon, authenticated
  using (exists (select 1 from public.offers o where o.id = offer_id));
create policy "Staff change the items of offers they may change" on public.offer_items
  for all to authenticated
  using (exists (
    select 1 from public.offers o where o.id = offer_id
      and ((select public.is_owner()) or o.branch_ids = array[(select public.my_branch())])
  ))
  with check (exists (
    select 1 from public.offers o where o.id = offer_id
      and ((select public.is_owner()) or o.branch_ids = array[(select public.my_branch())])
  ));

-- Reviews: prices are the same decision for every branch, so only owners decide; staff read.
create policy "Staff read reviews" on public.product_reviews
  for select to authenticated using ((select public.is_staff()));
create policy "Owners decide reviews" on public.product_reviews
  for all to authenticated
  using ((select public.is_owner())) with check ((select public.is_owner()));

-- Orders: never visitors. Staff read their branches' orders; no one writes directly.
create policy "Staff read orders of their branches" on public.orders
  for select to authenticated using ((select public.can_see_branch(branch_id)));
create policy "Staff read items of orders they see" on public.order_items
  for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));
create policy "Staff read history of orders they see" on public.order_status_history
  for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id));

------------------------------------------------------------------------------------------------
-- Table rights on top of RLS (Supabase grants everything to anon and authenticated by default).
------------------------------------------------------------------------------------------------
revoke all on public.staff, public.product_sync_runs, public.product_import_rows,
  public.products, public.product_prices, public.product_reviews, public.orders,
  public.order_items, public.order_status_history, public.orphan_overrides
  from anon;
revoke insert, update, delete, truncate on public.branches from anon, authenticated;
revoke insert, update, delete, truncate on public.hidden_products, public.featured_products,
  public.offers, public.offer_items from anon;
revoke insert, update, delete, truncate on public.staff, public.product_sync_runs,
  public.product_import_rows, public.products, public.product_prices, public.orders,
  public.order_items, public.order_status_history
  from authenticated;
revoke all on public.product_import_rows from authenticated;
revoke all on sequence public.order_number_seq from anon, authenticated;
