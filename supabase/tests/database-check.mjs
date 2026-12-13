// Checks the database without Supabase or Docker: runs every migration in PGlite (PostgreSQL
// compiled to WebAssembly, in memory) with small stand-ins for Supabase's auth schema and roles,
// then tries what visitors, managers, owners and the sync may and may not do.
// PGlite is not a dependency of the site, so it is installed only for this run:
//   npm install --no-save @electric-sql/pglite
//   node supabase/tests/database-check.mjs
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { OPEN_STATUSES } from '../../src/lib/orderFilters.js'
import {
  ORDER_COLUMNS,
  ORDER_HISTORY_COLUMNS,
  ORDER_ITEM_COLUMNS,
} from '../../src/lib/backend/panelQueries.js'

const project = fileURLToPath(new URL('../..', import.meta.url))
const db = new PGlite()

await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (
    id uuid primary key, email text, last_sign_in_at timestamptz, email_change text default ''
  );
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema public, auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated, service_role;
  -- Like the real project: no role gets any right on new tables or functions by default, so
  -- every right must come from the migrations. (A default "grant all" here once hid a missing
  -- grant: npm run sync-products got "permission denied for table product_import_rows".)
  alter default privileges in schema public revoke execute on functions from public;
  -- The worst case for the sync key: functions granted to it by default. The migrations must
  -- take back all but the two sync functions.
  alter default privileges in schema public grant execute on functions to service_role;
  create publication supabase_realtime;
  -- The small part of Supabase Storage the offer pictures use: the buckets, and the objects with
  -- row-level security (policies decide who may put a file in). The real project grants these
  -- tables to its roles and lets the policies decide, so this does the same.
  create schema storage;
  create table storage.buckets (
    id text primary key, name text not null, public boolean default false,
    file_size_limit bigint, allowed_mime_types text[]
  );
  create table storage.objects (
    id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets (id), name text, owner uuid
  );
  alter table storage.objects enable row level security;
  grant usage on schema storage to anon, authenticated, service_role;
  grant all on storage.objects, storage.buckets to anon, authenticated, service_role;
`)

const dir = join(project, 'supabase', 'migrations')
for (const file of readdirSync(dir).sort()) {
  await db.exec(readFileSync(join(dir, file), 'utf8'))
  console.log('applied', file)
}

const OWNER = '00000000-0000-0000-0000-000000000001'
const MANAGER_K14 = '00000000-0000-0000-0000-000000000002'
const STRANGER = '00000000-0000-0000-0000-000000000003'
await db.exec(`
  insert into auth.users values ('${OWNER}', 'o@x'), ('${MANAGER_K14}', 'm@x'), ('${STRANGER}', 's@x');
  insert into public.staff (user_id, role, branch_id) values ('${OWNER}', 'owner', null), ('${MANAGER_K14}', 'manager', 'kilo-14');
`)

async function as(role, sub, sql, params = []) {
  await db.exec(
    `reset role; select set_config('request.jwt.claim.sub', '${sub ?? ''}', false); set role ${role};`,
  )
  try {
    const result = await db.query(sql, params)
    return { rows: result.rows }
  } catch (error) {
    return { error: error.message }
  } finally {
    await db.exec('reset role')
  }
}

let failures = 0
function check(name, ok, detail) {
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(detail)}`,
  )
  if (!ok) failures += 1
}

// Supabase's safeupdate guard refuses a DELETE or UPDATE without a WHERE clause, even inside a
// function called through the API ("DELETE requires a WHERE clause"). PGlite does not have it,
// so this looks for such statements: in every function as the database holds it after all
// migrations (an applied migration file may still hold an older, replaced body), and in the
// statements of the migration files outside function bodies.
// Returns the statements that have no WHERE of their own (not one inside brackets).
function findDeleteOrUpdateWithoutWhere(sql) {
  const code = sql
    .replace(/--[^\n]*/g, '') // comments
    .replace(/'(?:[^']|'')*'/g, "''") // text in quotes
  const found = []
  // "delete from x", and "update x [alias] set" that is not the "do update set" of an upsert.
  const start =
    /\bdelete\s+from\b|(?<!\bdo\s+)\bupdate\s+[\w.]+(?:\s+(?!set\b)\w+)?\s+set\b/gi
  for (const match of code.matchAll(start)) {
    let depth = 0
    let topLevel = ''
    for (const char of code.slice(match.index)) {
      if (char === '(') depth += 1
      else if (char === ')') depth -= 1
      else if (char === ';' && depth === 0) break
      if (depth < 0) break
      topLevel += depth === 0 ? char : ' '
    }
    if (!/\bwhere\b/i.test(topLevel)) {
      found.push(topLevel.replace(/\s+/g, ' ').trim().slice(0, 80))
    }
  }
  return found
}

// The finder itself: it must see the statement that broke the real sync, and not the upsert.
check(
  'the WHERE finder sees a DELETE without WHERE',
  findDeleteOrUpdateWithoutWhere('begin delete from public.product_prices; end')
    .length === 1,
)
check(
  'the WHERE finder ignores an upsert and a WHERE inside brackets only counts as missing',
  findDeleteOrUpdateWithoutWhere(
    `insert into t values (1) on conflict (id) do update set a = 1;
     update t set a = (select b from c where c.id = 1);
     delete from t where id = 1;`,
  ).length === 1,
)

const functionBodies = await db.query(`
  select p.proname as name, p.prosrc as body
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'`)
for (const { name, body } of functionBodies.rows) {
  const found = findDeleteOrUpdateWithoutWhere(body)
  check(
    `function ${name}: every DELETE and UPDATE has a WHERE`,
    found.length === 0,
    found,
  )
}
for (const file of readdirSync(dir).sort()) {
  const outsideFunctions = readFileSync(join(dir, file), 'utf8').replace(
    /create\s+(?:or\s+replace\s+)?function[\s\S]*?\$\$[\s\S]*?\$\$/gi,
    '',
  )
  const found = findDeleteOrUpdateWithoutWhere(outsideFunctions)
  check(
    `${file}: every DELETE and UPDATE has a WHERE`,
    found.length === 0,
    found,
  )
}

// Products through the sync, as the service role.
const hash = 'a'.repeat(64)
let r = await as(
  'service_role',
  null,
  `select public.start_product_sync('stock-report-2026-11-29', 'aaaaaaaaaaaa', '${hash}', 3) as id`,
)
const syncId = r.rows?.[0]?.id
check('service role starts a sync', syncId, r)
r = await as(
  'service_role',
  null,
  `insert into public.product_import_rows values
  (${syncId}, 'milk', 'حليب', 'dairy', 'piece', false, '{"al-mahamid": 16.5, "kilo-14": 17}'),
  (${syncId}, 'water-carton', 'مياه كرتون', 'water', 'carton', true, '{"al-mahamid": 14}'),
  (${syncId}, 'rice', 'رز', 'rice', 'piece', false, '{"al-mahamid": 120, "al-harazat": 118}')`,
)
check('service role uploads rows', !r.error, r)
r = await as('anon', null, `select public.finish_product_sync(${syncId})`)
check('anon cannot finish a sync', r.error, r)
r = await as(
  'service_role',
  null,
  `select public.finish_product_sync(${syncId}) as result`,
)
check('service role finishes the sync', r.rows?.[0]?.result?.prices === 5, r)

const order = (extra = {}) => ({
  branchId: 'al-mahamid',
  mode: 'pickup',
  name: 'أحمد',
  phone: '٠٥٥ ١٢٣ ٤٥٦٧',
  payment: 'card',
  items: [{ posCode: 'milk', quantity: 2 }],
  website: '',
  ...extra,
})
const place = (o, role = 'anon', sub = null) =>
  as(role, sub, 'select public.place_order($1) as result', [JSON.stringify(o)])

r = await place(order())
check(
  'anon places a pickup order, Arabic digits in the phone',
  r.rows?.[0]?.result?.number === 'MH-1001' && r.rows[0].result.total == 33,
  r,
)
r = await as('anon', null, 'select * from public.orders')
check('anon cannot read orders', r.error, r)
r = await as('anon', null, 'select * from public.order_items')
check('anon cannot read order items', r.error, r)
r = await as(
  'anon',
  null,
  `insert into public.orders (number, branch_id, mode, customer_name, customer_phone, payment, subtotal, total) values ('X', 'al-mahamid', 'pickup', 'x', '966551234567', 'card', 1, 1)`,
)
check('anon cannot insert an order directly', r.error, r)
r = await as(
  'authenticated',
  STRANGER,
  'select count(*)::int as n from public.orders',
)
check('a login without a staff row sees no orders', r.rows?.[0]?.n === 0, r)

for (const [name, o, code] of [
  ['honeypot', order({ website: 'http://spam' }), 'order_refused'],
  ['bad phone', order({ phone: '12345' }), 'invalid_phone'],
  ['no name', order({ name: '  ' }), 'invalid_name'],
  ['unknown branch', order({ branchId: 'nowhere' }), 'unknown_branch'],
  [
    'delivery from Al Harazat',
    order({
      branchId: 'al-harazat',
      mode: 'delivery',
      items: [{ posCode: 'rice', quantity: 1 }],
    }),
    'branch_does_not_deliver',
  ],
  [
    'item not sold in the branch',
    order({ branchId: 'kilo-14', items: [{ posCode: 'rice', quantity: 1 }] }),
    'item_not_available',
  ],
  [
    'unknown item',
    order({ items: [{ posCode: 'nope', quantity: 1 }] }),
    'item_not_available',
  ],
  [
    'quantity 0',
    order({ items: [{ posCode: 'milk', quantity: 0 }] }),
    'invalid_quantity',
  ],
  [
    'quantity 1.5',
    order({ items: [{ posCode: 'milk', quantity: 1.5 }] }),
    'invalid_quantity',
  ],
  [
    'quantity as text',
    order({ items: [{ posCode: 'milk', quantity: '2' }] }),
    'invalid_quantity',
  ],
  ['item not an object', order({ items: ['milk'] }), 'invalid_items'],
  [
    'same item twice',
    order({
      items: [
        { posCode: 'milk', quantity: 1 },
        { posCode: 'milk', quantity: 1 },
      ],
    }),
    'invalid_items',
  ],
  ['empty', order({ items: [] }), 'empty_order'],
  [
    'pickup-only in delivery',
    order({
      mode: 'delivery',
      distanceKm: 1,
      items: [
        { posCode: 'water-carton', quantity: 2 },
        { posCode: 'milk', quantity: 1 },
      ],
    }),
    'pickup_only_in_delivery',
  ],
  [
    'below minimum',
    order({
      mode: 'delivery',
      distanceKm: 1,
      items: [{ posCode: 'milk', quantity: 1 }],
    }),
    'below_minimum',
  ],
  [
    'too far',
    order({
      mode: 'delivery',
      distanceKm: 6,
      items: [{ posCode: 'milk', quantity: 2 }],
    }),
    'too_far',
  ],
  ['bad payment', order({ payment: 'bitcoin' }), 'invalid_payment'],
  [
    'change note too small',
    order({
      payment: 'cash',
      change: 50,
      items: [{ posCode: 'milk', quantity: 4 }],
    }),
    'invalid_change',
  ],
  [
    'change note not a note',
    order({ payment: 'cash', change: 70 }),
    'invalid_change',
  ],
]) {
  r = await place(o)
  check(`refuses: ${name}`, r.error === code, r)
}

r = await place(
  order({
    phone: '0561111111',
    mode: 'delivery',
    distanceKm: 2.4,
    payment: 'cash',
    change: 50,
    items: [{ posCode: 'milk', quantity: 2 }],
  }),
)
check(
  'delivery 2.4 km: fee 5, change from 50 (33 + at most 10)',
  r.rows?.[0]?.result?.deliveryFee == 5 && r.rows[0].result.total == 38,
  r,
)
r = await place(
  order({
    phone: '0561111112',
    mode: 'delivery',
    items: [{ posCode: 'milk', quantity: 2 }],
  }),
)
check(
  'delivery without a location: fee to confirm (null)',
  r.rows?.[0]?.result?.deliveryFee === null,
  r,
)
r = await place(
  order({
    phone: '0561111113',
    mode: 'delivery',
    distanceKm: 4,
    items: [{ posCode: 'rice', quantity: 2 }],
  }),
)
check('delivery from 200: free', r.rows?.[0]?.result?.deliveryFee == 0, r)
r = await place(
  order({
    phone: '0561111114',
    branchId: 'al-harazat',
    items: [{ posCode: 'rice', quantity: 1 }],
  }),
)
check(
  'pickup-only branch takes pickup orders',
  r.rows?.[0]?.result?.number?.startsWith('HZ-'),
  r,
)
r = await place(order({ phone: '0561111115', branchId: 'kilo-14' }))
check('kilo-14 order', r.rows?.[0]?.result?.number?.startsWith('K14-'), r)

await place(order({ phone: '0599999999' }))
await place(order({ phone: '0599999999' }))
await place(order({ phone: '+966 59 999 9999' }))
r = await place(order({ phone: '00966599999999' }))
check(
  '4th order from one phone in 10 minutes is refused',
  r.error === 'too_many_orders',
  r,
)

// Staff views.
r = await as(
  'authenticated',
  MANAGER_K14,
  'select branch_id from public.orders',
)
check(
  'manager sees only their branch',
  r.rows?.length === 1 && r.rows[0].branch_id === 'kilo-14',
  r,
)
r = await as(
  'authenticated',
  MANAGER_K14,
  'select count(*)::int as n from public.order_items',
)
check('manager sees only their order items', r.rows?.[0]?.n === 1, r)
r = await as(
  'authenticated',
  OWNER,
  'select count(*)::int as n from public.orders',
)
check('owner sees all orders', r.rows?.[0]?.n === 9, r)
r = await as(
  'authenticated',
  OWNER,
  `select id from public.orders where number = 'MH-1001'`,
)
const mhOrder = r.rows[0].id
r = await as(
  'authenticated',
  MANAGER_K14,
  `select public.set_order_status('${mhOrder}', 'preparing')`,
)
check(
  'manager cannot change another branch order',
  r.error === 'order_not_found',
  r,
)
r = await as(
  'authenticated',
  MANAGER_K14,
  `update public.orders set status = 'preparing'`,
)
check('manager cannot update orders directly', r.error, r)
r = await as(
  'authenticated',
  OWNER,
  `select public.set_order_status('${mhOrder}', 'delivered')`,
)
check('owner cannot skip steps', r.error === 'step_not_allowed', r)
r = await as(
  'authenticated',
  OWNER,
  `select public.set_order_status('${mhOrder}', 'preparing')`,
)
check('owner moves new → preparing', !r.error, r)
r = await as(
  'authenticated',
  OWNER,
  `select public.set_order_status('${mhOrder}', 'out_for_delivery')`,
)
check(
  'a pickup order never goes out for delivery',
  r.error === 'step_not_allowed',
  r,
)
r = await as(
  'authenticated',
  OWNER,
  `select public.set_order_status('${mhOrder}', 'cancelled', '  ')`,
)
check('cancel needs a reason', r.error === 'reason_required', r)
r = await as(
  'authenticated',
  OWNER,
  `select public.set_order_status('${mhOrder}', 'cancelled', 'الزبون ألغى')`,
)
check('owner cancels with a reason', !r.error, r)
r = await as(
  'authenticated',
  OWNER,
  `select to_status, changed_by from public.order_status_history where order_id = '${mhOrder}' order by id`,
)
check(
  'history: who and when',
  r.rows?.length === 3 &&
    r.rows[2].changed_by === OWNER &&
    r.rows[0].changed_by === null,
  r,
)
r = await as(
  'anon',
  null,
  `select public.set_order_status('${mhOrder}', 'preparing')`,
)
check('anon cannot change a status', r.error, r)

// Overrides.
r = await as(
  'anon',
  null,
  `insert into public.hidden_products (pos_code, branch_id) values ('milk', 'kilo-14')`,
)
check('anon cannot hide products', r.error, r)
r = await as(
  'authenticated',
  MANAGER_K14,
  `insert into public.hidden_products (pos_code, branch_id) values ('milk', 'al-mahamid')`,
)
check('manager cannot hide in another branch', r.error, r)
r = await as(
  'authenticated',
  MANAGER_K14,
  `insert into public.hidden_products (pos_code, branch_id) values ('milk', 'kilo-14'), ('gone-code', 'kilo-14')`,
)
check('manager hides in their branch', !r.error, r)
r = await place(order({ phone: '0571111111', branchId: 'kilo-14' }))
check('a hidden product cannot be ordered', r.error === 'item_not_available', r)
r = await as(
  'authenticated',
  OWNER,
  'select kind, pos_code from public.orphan_overrides',
)
check(
  'an override for a code not in the data is listed',
  r.rows?.length === 1 && r.rows[0].pos_code === 'gone-code',
  r,
)
r = await as(
  'authenticated',
  MANAGER_K14,
  `insert into public.product_reviews (pos_code, kind) values ('milk', 'price')`,
)
check('manager cannot decide reviews', r.error, r)
r = await as(
  'authenticated',
  OWNER,
  `insert into public.product_reviews (pos_code, kind, decision, fixed_name) values ('milk', 'name', 'fixed', 'حليب طازج')`,
)
check('owner fixes a name', !r.error, r)
// Offers go through save_offer (Stage D), which the Stage D section below tries in full. Here only
// what the rest of this section needs: one running offer of Kilo 14, and an old one.
const riyadhDay = async (offsetDays) =>
  (
    await db.query(
      `select to_char((now() at time zone 'Asia/Riyadh')::date + $1::int, 'YYYY-MM-DD') as day`,
      [offsetDays],
    )
  ).rows[0].day
const offerFor = async (changes = {}) => ({
  id: null,
  titleAr: 'عرض الأسبوع',
  titleEn: 'Offer of the week',
  detailsAr: 'منتجات بسعرها المعتاد',
  detailsEn: 'Products at their usual price',
  startsOn: await riyadhDay(-1),
  endsOn: await riyadhDay(5),
  branchIds: ['kilo-14'],
  active: true,
  items: ['milk'],
  ...changes,
})
const saveOffer = (value, sub = OWNER) =>
  as('authenticated', sub, 'select public.save_offer($1) as r', [
    JSON.stringify(value),
  ])
r = await saveOffer(await offerFor({ branchIds: ['al-mahamid'] }), MANAGER_K14)
check('manager cannot add an offer for another branch', r.error, r)
r = await saveOffer(await offerFor(), MANAGER_K14)
check('manager adds an offer for their branch', r.rows?.[0]?.r?.saved, r)
await db.exec(
  `insert into public.offers (title_ar, starts_on, ends_on) values ('قديم', '2020-01-01', '2020-01-02')`,
)
r = await as('anon', null, 'select title_ar from public.offers')
check(
  'anon cannot read the offers table (running offers come with get_public_settings)',
  r.error,
  r,
)
r = await as('anon', null, 'select * from public.staff')
check('anon cannot read staff', r.error, r)
r = await as('authenticated', MANAGER_K14, 'select user_id from public.staff')
check('manager reads only their own staff row', r.rows?.length === 1, r)
r = await as('anon', null, 'select * from public.products')
check('anon cannot read products table', r.error, r)
r = await as(
  'anon',
  null,
  `select public.start_product_sync('x', 'y', '${hash}', 1)`,
)
check('anon cannot start a sync', r.error, r)
r = await as('anon', null, `select public.delete_old_orders()`)
check('anon cannot delete old orders', r.error, r)

// The rights of each role on the tables (20261205130000_table_grants.sql), exactly.
r = await as('anon', null, 'select id from public.branches')
check('anon has no table rights, not even on branches', r.error, r)
r = await as('service_role', null, 'select * from public.orders')
check('the sync key cannot read orders', r.error, r)
r = await as('service_role', null, 'select * from public.staff')
check('the sync key cannot read staff', r.error, r)
r = await as(
  'service_role',
  null,
  `insert into public.products (pos_code, name, category, unit, source, source_version) values ('x', 'x', 'x', 'x', 'x', 'x')`,
)
check(
  'the sync key cannot write products directly (only through finish_product_sync)',
  r.error,
  r,
)
r = await as('service_role', null, 'select * from public.product_import_rows')
check(
  'the sync key only inserts upload rows, it does not read them',
  r.error,
  r,
)
r = await as('service_role', null, `select public.place_order('{}')`)
check(
  'the sync key cannot place orders',
  r.error?.includes('permission denied'),
  r,
)
r = await as('service_role', null, 'select public.delete_old_orders()')
check('the sync key cannot run the cleanup', r.error, r)
r = await as(
  'authenticated',
  OWNER,
  `insert into public.product_import_rows values (1, 'x', 'x', 'x', 'x', false, '{}')`,
)
check('a login cannot upload product rows', r.error, r)
r = await as(
  'authenticated',
  OWNER,
  `update public.branches set delivers = false`,
)
check('a login cannot change branches directly', r.error, r)
r = await as('authenticated', OWNER, `delete from public.order_status_history`)
check('a login cannot erase order history', r.error, r)
r = await as(
  'authenticated',
  STRANGER,
  `insert into public.hidden_products (pos_code, branch_id) values ('milk', 'al-mahamid')`,
)
check('a login without a staff row cannot hide products', r.error, r)
r = await as(
  'authenticated',
  STRANGER,
  'select count(*)::int as n from public.products',
)
check('a login without a staff row sees no products', r.rows?.[0]?.n === 0, r)

r = await as('anon', null, 'select public.get_public_settings() as s')
const settings = r.rows?.[0]?.s
check(
  'anon reads public settings',
  settings?.branches?.length === 4 &&
    settings.hidden['kilo-14'].length === 2 &&
    settings.reviews.milk.name === 'حليب طازج' &&
    settings.productSync.version === 'aaaaaaaaaaaa' &&
    settings.offers.length === 1,
  r.error ?? settings,
)

// ── Stage C: the panel saves branch settings, and place_order follows them at once ──────────
const original = settings.branches.find((branch) => branch.id === 'al-mahamid')
const settingsFor = (changes = {}) => ({
  delivers: original.delivers,
  deliveryOffMessage: original.deliveryOffMessage,
  hours: original.hours,
  zones: original.zones,
  minimumOrder: original.minimumOrder,
  freeFrom: original.freeFrom,
  ...changes,
})
const save = (branch, value, sub = OWNER) =>
  as('authenticated', sub, 'select public.save_branch_settings($1, $2) as r', [
    branch,
    JSON.stringify(value),
  ])
const branchRow = async (id) =>
  (await db.query('select * from public.branches where id = $1', [id])).rows[0]
const deliveryOrder = (phone, changes = {}) =>
  order({
    phone,
    mode: 'delivery',
    distanceKm: 2.4,
    items: [{ posCode: 'milk', quantity: 2 }], // 33 SAR at Al Mahamid
    ...changes,
  })

r = await as('anon', null, 'select public.save_branch_settings($1, $2)', [
  'al-mahamid',
  JSON.stringify(settingsFor()),
])
check('anon cannot save branch settings', r.error, r)
r = await save('al-mahamid', settingsFor(), STRANGER)
check(
  'a login without a staff row cannot save them',
  r.error === 'not_allowed',
  r,
)
r = await save('al-mahamid', settingsFor(), MANAGER_K14)
check('a manager cannot save another branch', r.error === 'not_allowed', r)
r = await save('nowhere', settingsFor())
check('an unknown branch is refused', r.error === 'unknown_branch', r)

// can_see_branch is always true or false, never null: a null passes `if not can_see_branch(…)`.
r = await as(
  'authenticated',
  STRANGER,
  `select public.can_see_branch('al-mahamid') as a, public.can_see_branch(null) as b`,
)
check(
  'can_see_branch is false (not null) for a login without a staff row',
  r.rows?.[0]?.a === false && r.rows[0].b === false,
  r,
)
// The same login cannot change an order's status either (the check set_order_status asks).
r = await db.query(`select id from public.orders where number = 'MH-1001'`)
const firstOrderId = r.rows[0].id
r = await as(
  'authenticated',
  STRANGER,
  `select public.set_order_status('${firstOrderId}', 'preparing')`,
)
check(
  'a login without a staff row cannot change an order’s status',
  r.error === 'order_not_found',
  r,
)
// Nor can a disabled owner, for orders or for settings.
await db.exec(
  `insert into public.staff (user_id, role, active) values ('${STRANGER}', 'owner', false)`,
)
r = await as(
  'authenticated',
  STRANGER,
  `select public.set_order_status('${firstOrderId}', 'preparing')`,
)
check(
  'a disabled owner cannot change an order’s status',
  r.error === 'order_not_found',
  r,
)
r = await save('al-mahamid', settingsFor(), STRANGER)
check('a disabled owner cannot save settings', r.error === 'not_allowed', r)
await db.exec(`delete from public.staff where user_id = '${STRANGER}'`)
r = await as(
  'authenticated',
  OWNER,
  'select public.branch_settings_problem($1)',
  [JSON.stringify(settingsFor())],
)
check('the helper checks are not callable from outside', r.error, r)

// What is refused changes nothing.
for (const [name, value, code] of [
  ['not an object', null, 'invalid_settings'],
  ['delivers as text', settingsFor({ delivers: 'yes' }), 'invalid_delivers'],
  [
    'message too long',
    settingsFor({ deliveryOffMessage: { ar: 'ا'.repeat(301), en: '' } }),
    'invalid_message',
  ],
  [
    'no message keys',
    settingsFor({ deliveryOffMessage: {} }),
    'invalid_message',
  ],
  ['no hours', settingsFor({ hours: [] }), 'invalid_hours'],
  ['hours not a list', settingsFor({ hours: 'always' }), 'invalid_hours'],
  [
    'hours with an empty text',
    settingsFor({ hours: [{ ...original.hours[0], time_en: ' ' }] }),
    'invalid_hours',
  ],
  ['no zones', settingsFor({ zones: [] }), 'invalid_zones'],
  ['zones not a list', settingsFor({ zones: {} }), 'invalid_zones'],
  [
    'zones not growing',
    settingsFor({
      zones: [
        { maxKm: 5, fee: 5, time_ar: 'x', time_en: 'x' },
        { maxKm: 3, fee: 10, time_ar: 'x', time_en: 'x' },
      ],
    }),
    'invalid_zones',
  ],
  [
    'a negative fee',
    settingsFor({
      zones: [{ maxKm: 3, fee: -1, time_ar: 'x', time_en: 'x' }],
    }),
    'invalid_zones',
  ],
  [
    'a distance as text',
    settingsFor({
      zones: [{ maxKm: '3', fee: 5, time_ar: 'x', time_en: 'x' }],
    }),
    'invalid_zones',
  ],
  [
    'a zone without its time',
    settingsFor({ zones: [{ maxKm: 3, fee: 5, time_ar: 'x' }] }),
    'invalid_zones',
  ],
  ['a negative minimum', settingsFor({ minimumOrder: -1 }), 'invalid_minimum'],
  ['a minimum as text', settingsFor({ minimumOrder: '20' }), 'invalid_minimum'],
  [
    'no free-delivery amount',
    settingsFor({ freeFrom: null }),
    'invalid_free_from',
  ],
  [
    'free delivery below the minimum',
    settingsFor({ minimumOrder: 50, freeFrom: 40 }),
    'invalid_free_from',
  ],
]) {
  r = await save('al-mahamid', value)
  check(`refuses settings: ${name}`, r.error === code, r)
}
let row = await branchRow('al-mahamid')
check(
  'refused settings left the branch as it was',
  row.delivers === true &&
    Number(row.minimum_order) === 20 &&
    row.zones.length === 2 &&
    row.updated_by === null,
  row,
)

// A raised minimum: the very next order is held to it.
r = await save('al-mahamid', settingsFor({ minimumOrder: 40 }))
check('an owner saves a branch', r.rows?.[0]?.r?.saved === true, r)
row = await branchRow('al-mahamid')
check(
  'it records who saved and when',
  row.updated_by === OWNER && Number(row.minimum_order) === 40,
  row,
)
r = await place(deliveryOrder('0571111101'))
check(
  'a raised minimum refuses a smaller delivery order',
  r.error === 'below_minimum',
  r,
)
r = await place(
  deliveryOrder('0571111102', { items: [{ posCode: 'milk', quantity: 3 }] }),
)
check(
  'and accepts one that reaches it (49.5)',
  r.rows?.[0]?.result?.subtotal == 49.5,
  r,
)
r = await place(order({ phone: '0571111103' }))
check(
  'the minimum never holds back a pickup order',
  r.rows?.[0]?.result?.total == 33,
  r,
)

// A manager saves their own branch, with the texts trimmed and unknown keys dropped.
r = await save(
  'kilo-14',
  {
    ...settingsFor(),
    hours: [
      {
        days_ar: '  كل يوم ',
        days_en: 'Daily',
        time_ar: '9–5',
        time_en: '9–5',
        evil: 'x',
      },
    ],
    extra: 'ignored',
  },
  MANAGER_K14,
)
check('a manager saves their own branch', r.rows?.[0]?.r?.saved === true, r)
row = await branchRow('kilo-14')
check(
  'texts are trimmed and unknown keys are not kept',
  row.hours.length === 1 &&
    row.hours[0].days_ar === 'كل يوم' &&
    !('evil' in row.hours[0]),
  row.hours,
)

// Delivery switched off: no delivery order, pickup still works.
r = await save(
  'al-mahamid',
  settingsFor({
    delivers: false,
    deliveryOffMessage: { ar: 'مغلق مؤقتًا', en: 'Closed for now' },
  }),
)
check('delivery is switched off', r.rows?.[0]?.r?.saved === true, r)
r = await place(deliveryOrder('0571111104'))
check(
  'then a delivery order is refused',
  r.error === 'branch_does_not_deliver',
  r,
)
r = await place(order({ phone: '0571111105' }))
check(
  'and a pickup order is still accepted',
  r.rows?.[0]?.result?.total == 33,
  r,
)
r = await as('anon', null, 'select public.get_public_settings() as s')
const offBranch = r.rows?.[0]?.s?.branches?.find((b) => b.id === 'al-mahamid')
check(
  'the public settings carry the new values',
  offBranch?.delivers === false &&
    offBranch.deliveryOffMessage.en === 'Closed for now' &&
    // (this save brought the minimum back to the original 20)
    Number(offBranch.minimumOrder) === 20,
  offBranch,
)

// New fees and zones: the fee and the reach follow the saved zones.
r = await save(
  'al-mahamid',
  settingsFor({
    delivers: true,
    minimumOrder: 20,
    freeFrom: 100,
    zones: [{ maxKm: 1, fee: 3, time_ar: 'قريب', time_en: 'near' }],
  }),
)
check(
  'delivery is back on with one small zone',
  r.rows?.[0]?.r?.saved === true,
  r,
)
r = await place(deliveryOrder('0571111106', { distanceKm: 0.8 }))
check(
  'the fee is the new zone’s (3)',
  r.rows?.[0]?.result?.deliveryFee == 3 && r.rows[0].result.total == 36,
  r,
)
r = await place(deliveryOrder('0571111107', { distanceKm: 2.4 }))
check('a place beyond the new last zone is too far', r.error === 'too_far', r)
r = await place(
  deliveryOrder('0571111108', {
    distanceKm: 0.8,
    items: [{ posCode: 'milk', quantity: 7 }], // 115.5, above the new free-delivery amount
  }),
)
check(
  'free delivery starts at the new amount',
  r.rows?.[0]?.result?.deliveryFee == 0 && r.rows[0].result.total == 115.5,
  r,
)
// Change must be larger than the most the order can cost, with the new highest fee (3).
r = await place(
  deliveryOrder('0571111109', {
    distanceKm: 0.8,
    payment: 'cash',
    change: 50,
    items: [{ posCode: 'milk', quantity: 3 }], // 49.5 + 3 = 52.5, so 50 is too small
  }),
)
check(
  'a change note is checked against the new fee',
  r.error === 'invalid_change',
  r,
)

// Back to what the branch had, so the checks below start from the seed.
r = await save('al-mahamid', settingsFor())
check(
  'the original settings can be saved back',
  r.rows?.[0]?.r?.saved === true,
  r,
)

// ── Stage D: offers and featured products, saved only through functions ─────────────────────
const offerRows = async () =>
  (
    await db.query(
      `select o.id, o.title_ar, o.branch_ids, o.active,
              coalesce(array_agg(i.pos_code order by i.position) filter (where i.pos_code is not null), '{}') as items
       from public.offers o left join public.offer_items i on i.offer_id = o.id
       group by o.id order by o.title_ar`,
    )
  ).rows
const publicSettings = async () =>
  (await as('anon', null, 'select public.get_public_settings() as s')).rows[0].s

for (const table of ['offers', 'offer_items', 'featured_products']) {
  r = await as('authenticated', OWNER, `delete from public.${table} where true`)
  check(`an owner cannot delete from ${table} directly`, r.error, r)
}
r = await as(
  'authenticated',
  OWNER,
  `insert into public.offers (title_ar, starts_on, ends_on) values ('x', '2026-01-01', '2026-01-02')`,
)
check('an owner cannot insert an offer directly', r.error, r)
r = await as(
  'authenticated',
  MANAGER_K14,
  `insert into public.featured_products (branch_id, pos_code) values ('kilo-14', 'milk')`,
)
check('a manager cannot insert a featured product directly', r.error, r)
r = await as(
  'authenticated',
  OWNER,
  'select count(*)::int as n from public.offers',
)
check('staff still read every offer, expired ones too', r.rows?.[0]?.n === 2, r)

// Who may call.
r = await as('anon', null, 'select public.save_offer($1)', [
  JSON.stringify(await offerFor()),
])
check('anon cannot save an offer', r.error, r)
r = await as('anon', null, `select public.delete_offer(gen_random_uuid())`)
check('anon cannot delete an offer', r.error, r)
r = await as(
  'anon',
  null,
  `select public.set_featured_products('kilo-14', '["milk"]')`,
)
check('anon cannot set featured products', r.error, r)
r = await saveOffer(await offerFor(), STRANGER)
check(
  'a login that is not (or no longer) staff cannot save an offer',
  r.error === 'not_allowed',
  r,
)
r = await as(
  'authenticated',
  STRANGER,
  `select public.set_featured_products('kilo-14', '[]')`,
)
check(
  'a login that is not (or no longer) staff cannot set featured products',
  r.error === 'not_allowed',
  r,
)
r = await as(
  'authenticated',
  STRANGER,
  `select public.delete_offer((select id from public.offers limit 1))`,
)
check(
  'a login that is not (or no longer) staff cannot delete an offer',
  r.error === 'not_allowed',
  r,
)
r = await as('authenticated', OWNER, 'select public.offer_problem($1)', [
  JSON.stringify(await offerFor()),
])
check('the helper functions are not callable by logins', r.error, r)
r = await as(
  'authenticated',
  OWNER,
  `select public.can_edit_offer(array['kilo-14'], 'manager')`,
)
check('can_edit_offer is not callable by logins either', r.error, r)

// An owner's offers: every refusal is an error code, and a refused save changes nothing.
const before = JSON.stringify(await offerRows())
const refusals = [
  ['an offer that is not an object', 'invalid_offer', 'null'],
  ['a bad id', 'invalid_offer', { id: 'abc' }],
  ['an empty title', 'invalid_title', { titleAr: '   ' }],
  [
    'a title over 120 characters',
    'invalid_title',
    { titleAr: 'ع'.repeat(121) },
  ],
  ['a missing English title', 'invalid_title', { titleEn: undefined }],
  [
    'details over 500 characters',
    'invalid_details',
    { detailsEn: 'x'.repeat(501) },
  ],
  ['a date that is not a date', 'invalid_dates', { startsOn: '2026-02-30' }],
  ['a date that is not text', 'invalid_dates', { endsOn: 20261212 }],
  [
    'an offer that ends before it starts',
    'invalid_dates',
    { startsOn: '2026-12-10', endsOn: '2026-12-09' },
  ],
  ['active that is not true or false', 'invalid_active', { active: 'yes' }],
  [
    'branches that are not a list',
    'invalid_branches',
    { branchIds: 'kilo-14' },
  ],
  ['an empty list of branches', 'invalid_branches', { branchIds: [] }],
  ['an unknown branch', 'invalid_branches', { branchIds: ['nowhere'] }],
  ['a branch twice', 'invalid_branches', { branchIds: ['kilo-14', 'kilo-14'] }],
  ['items that are not a list', 'invalid_items', { items: 'milk' }],
  [
    'a code that is not in the data',
    'invalid_items',
    { items: ['no-such-code'] },
  ],
  ['a code that is not text', 'invalid_items', { items: [12] }],
  ['a product twice', 'invalid_items', { items: ['milk', 'milk'] }],
  [
    '41 products',
    'invalid_items',
    { items: Array.from({ length: 41 }, (_, n) => `p${n}`) },
  ],
  [
    'a product the offer’s branch does not sell',
    'invalid_items',
    { items: ['rice'] },
  ],
]
for (const [name, code, changes] of refusals) {
  const value =
    changes === 'null'
      ? null
      : await offerFor({ branchIds: ['kilo-14'], ...changes })
  r = await saveOffer(value)
  check(`save_offer refuses ${name}`, r.error === code, r)
}
check(
  'refused saves leave the offers as they were',
  JSON.stringify(await offerRows()) === before,
)

// A new offer for every branch, with products in the order given.
r = await saveOffer(
  await offerFor({
    titleAr: 'عرض كل الفروع',
    branchIds: null,
    items: ['rice', 'milk', 'water-carton'],
  }),
)
const allBranchesOffer = r.rows?.[0]?.r?.id
check('an owner adds an offer for every branch', allBranchesOffer, r)
r = (await offerRows()).find((row) => row.id === allBranchesOffer)
check(
  'its products keep their order, a pickup-only product can be in an offer, and it is for all branches',
  r?.branch_ids === null &&
    JSON.stringify(r.items) === '["rice","milk","water-carton"]',
  r,
)
r = await saveOffer(
  await offerFor({
    titleAr: 'عرض الكل مرة ثانية',
    branchIds: null,
    items: ['rice'],
  }),
)
check(
  'a product sold by any branch is fine in an offer for all',
  r.rows?.[0]?.r?.saved,
  r,
)

// The public settings carry running offers with the category of each product.
let publicOffers = (await publicSettings()).offers
check(
  'get_public_settings has the running offers (the old one is not there)',
  publicOffers.length === 3 &&
    !publicOffers.some((offer) => offer.title_ar === 'قديم'),
  publicOffers.map((offer) => offer.title_ar),
)
r = publicOffers.find((offer) => offer.id === allBranchesOffer)
check(
  'each product of an offer comes with its category, in order',
  JSON.stringify(r?.items) ===
    '[{"id":"rice","category":"rice"},{"id":"milk","category":"dairy"},{"id":"water-carton","category":"water"}]',
  r?.items,
)
check(
  'an offer for all branches has no branch list, one for a branch has it',
  r.branchIds === null &&
    JSON.stringify(
      publicOffers.find((offer) => offer.title_ar === 'عرض الأسبوع')?.branchIds,
    ) === '["kilo-14"]',
  publicOffers.map((offer) => offer.branchIds),
)

// Changing an offer: who may.
const managerOffer = (await offerRows()).find(
  (row) => row.title_ar === 'عرض الأسبوع',
)
r = await saveOffer(
  await offerFor({
    id: managerOffer.id,
    titleAr: 'عرض الأسبوع (معدّل)',
    items: ['milk'],
  }),
  MANAGER_K14,
)
check('a manager changes their branch’s offer', r.rows?.[0]?.r?.saved, r)
r = await saveOffer(
  await offerFor({
    id: managerOffer.id,
    branchIds: ['al-mahamid'],
    items: ['milk'],
  }),
  MANAGER_K14,
)
check(
  'a manager cannot move their offer to another branch',
  r.error === 'not_allowed',
  r,
)
r = await saveOffer(
  await offerFor({ id: managerOffer.id, branchIds: null, items: ['milk'] }),
  MANAGER_K14,
)
check(
  'a manager cannot make their offer an all-branch one',
  r.error === 'not_allowed',
  r,
)
r = await saveOffer(
  await offerFor({
    id: allBranchesOffer,
    branchIds: ['kilo-14'],
    items: ['milk'],
  }),
  MANAGER_K14,
)
check(
  'a manager cannot change an owner’s offer for all branches',
  r.error === 'owner_offer',
  r,
)
r = await as('authenticated', MANAGER_K14, 'select public.delete_offer($1)', [
  allBranchesOffer,
])
check(
  'a manager cannot delete an owner’s offer for all branches',
  r.error === 'owner_offer',
  r,
)
r = await saveOffer(
  await offerFor({ id: '11111111-1111-4111-8111-111111111111' }),
)
check(
  'changing an offer that does not exist is refused',
  r.error === 'unknown_offer',
  r,
)
r = await saveOffer(
  await offerFor({
    id: managerOffer.id,
    branchIds: ['al-mahamid'],
    items: ['rice'],
    active: false,
  }),
)
check(
  'an owner moves it to another branch and pauses it',
  r.rows?.[0]?.r?.saved,
  r,
)
check(
  'a paused offer is not in the public settings',
  (await publicSettings()).offers.every(
    (offer) => offer.id !== managerOffer.id,
  ),
)
r = await saveOffer(
  await offerFor({
    id: managerOffer.id,
    branchIds: ['kilo-14'],
    items: ['milk'],
  }),
  MANAGER_K14,
)
check('now it is not the manager’s to change', r.error === 'not_allowed', r)
r = await as('authenticated', OWNER, 'select public.delete_offer($1)', [
  managerOffer.id,
])
check(
  'an owner deletes an offer',
  r.rows?.[0]?.delete_offer?.deleted === true,
  r,
)
r = await db.query(
  'select count(*)::int as n from public.offer_items where offer_id = $1',
  [managerOffer.id],
)
check('its products go with it', r.rows[0].n === 0, r)
r = await as('authenticated', OWNER, 'select public.delete_offer($1)', [
  managerOffer.id,
])
check(
  'deleting it again says it does not exist',
  r.error === 'unknown_offer',
  r,
)
r = await saveOffer(
  await offerFor({
    id: allBranchesOffer,
    titleAr: 'عرض كل الفروع',
    branchIds: null,
    items: ['milk', 'rice'],
  }),
)
r = (await offerRows()).find((row) => row.id === allBranchesOffer)
check(
  'saving again replaces the products and their order',
  JSON.stringify(r?.items) === '["milk","rice"]',
  r,
)
// A product sold only by a branch outside the offer is refused, one sold by it is fine.
r = await saveOffer(
  await offerFor({ branchIds: ['al-harazat'], items: ['milk'] }),
)
check(
  'a product the offer’s only branch does not sell is refused',
  r.error === 'invalid_items',
  r,
)
r = await saveOffer(
  await offerFor({ branchIds: ['al-harazat'], items: ['rice'] }),
)
check('a product that branch sells is fine', r.rows?.[0]?.r?.saved, r)
// An offer that has not started yet, or has ended, is saved but not public.
r = await saveOffer(
  await offerFor({
    titleAr: 'قادم',
    branchIds: null,
    items: [],
    startsOn: await riyadhDay(2),
    endsOn: await riyadhDay(9),
  }),
)
check(
  'an offer with no products and a start in the future is saved',
  r.rows?.[0]?.r?.saved,
  r,
)
check(
  'it is not public before its first day',
  (await publicSettings()).offers.every((offer) => offer.title_ar !== 'قادم'),
)
await db.exec(
  `update public.offers set starts_on = (now() at time zone 'Asia/Riyadh')::date where title_ar = 'قادم'`,
)
check(
  'it is public from its first day',
  (await publicSettings()).offers.some(
    (offer) => offer.title_ar === 'قادم' && offer.items.length === 0,
  ),
)
await db.exec(
  `update public.offers set ends_on = (now() at time zone 'Asia/Riyadh')::date where title_ar = 'قادم'`,
)
check(
  'and on its last day',
  (await publicSettings()).offers.some((offer) => offer.title_ar === 'قادم'),
)
await db.exec(
  `update public.offers set starts_on = '2020-01-01', ends_on = '2020-01-02' where title_ar = 'قادم'`,
)
check(
  'but not after it',
  (await publicSettings()).offers.every((offer) => offer.title_ar !== 'قادم'),
)

// Featured products, per branch.
const featuredOf = async (branch) =>
  (
    await db.query(
      'select pos_code from public.featured_products where branch_id = $1 order by position',
      [branch],
    )
  ).rows.map((row) => row.pos_code)
const setFeatured = (branch, codes, sub = OWNER) =>
  as('authenticated', sub, 'select public.set_featured_products($1, $2) as r', [
    branch,
    JSON.stringify(codes),
  ])
r = await setFeatured('al-mahamid', ['rice', 'milk'])
check('an owner features products for a branch', r.rows?.[0]?.r?.count === 2, r)
check(
  'in the order given',
  JSON.stringify(await featuredOf('al-mahamid')) === '["rice","milk"]',
)
r = await setFeatured('al-mahamid', ['milk', 'rice'])
check(
  'saving again replaces the list, and its order',
  JSON.stringify(await featuredOf('al-mahamid')) === '["milk","rice"]',
  r,
)
r = await setFeatured('kilo-14', ['milk'], MANAGER_K14)
check('a manager features a product in their branch', r.rows?.[0]?.r?.saved, r)
r = await setFeatured('al-mahamid', ['milk'], MANAGER_K14)
check(
  'a manager cannot change another branch’s featured list',
  r.error === 'not_allowed',
  r,
)
r = await setFeatured('nowhere', [])
check('an unknown branch is refused', r.error === 'unknown_branch', r)
const featuredBefore = JSON.stringify(await featuredOf('al-mahamid'))
const featuredRefusals = [
  ['a list that is not a list', 'milk'],
  ['a pickup-only product', ['water-carton']],
  ['a code that is not in the data', ['no-such-code']],
  ['a code that is not text', [5]],
  ['a product twice', ['milk', 'milk']],
  ['25 products', Array.from({ length: 25 }, (_, n) => `p${n}`)],
]
for (const [name, codes] of featuredRefusals) {
  r = await setFeatured('al-mahamid', codes)
  check(
    `set_featured_products refuses ${name}`,
    r.error === 'invalid_featured',
    r,
  )
}
r = await setFeatured('al-harazat', ['milk'])
check(
  'a product that branch does not sell cannot be featured there',
  r.error === 'invalid_featured',
  r,
)
check(
  'refused saves leave the featured list as it was',
  JSON.stringify(await featuredOf('al-mahamid')) === featuredBefore,
)
r = (await publicSettings()).featured
check(
  'get_public_settings has each branch’s featured list with categories, in order',
  JSON.stringify(r['al-mahamid']) ===
    '[{"id":"milk","category":"dairy"},{"id":"rice","category":"rice"}]' &&
    r['kilo-14'].length === 1 &&
    r['al-harazat'] === undefined,
  r,
)
r = await setFeatured('al-mahamid', [])
check(
  'an empty list clears the branch’s choice (the site shows its default list)',
  r.rows?.[0]?.r?.count === 0 && (await featuredOf('al-mahamid')).length === 0,
  r,
)
check(
  'and the branch is then missing from the public featured lists',
  (await publicSettings()).featured['al-mahamid'] === undefined,
)
// A product that left the product data (a later sync) comes out of the public list with no
// category, and is listed with the other orphan overrides.
await db.exec(`
  insert into public.products (pos_code, name, category, unit, source, source_version)
    values ('temp-x', 'مؤقت', 'dairy', 'piece', 's', 'v');
  insert into public.product_prices (pos_code, branch_id, price, source, source_version)
    values ('temp-x', 'al-mahamid', 5, 's', 'v');
`)
r = await setFeatured('al-mahamid', ['milk', 'temp-x'])
check('a product of the data can be featured', r.rows?.[0]?.r?.count === 2, r)
await db.exec(`delete from public.products where pos_code = 'temp-x'`)
r = (await publicSettings()).featured['al-mahamid']
check(
  'a featured code that left the product data has no category (the site skips it)',
  r?.length === 2 && r[0].category === 'dairy' && r[1].category === null,
  r,
)
r = await as(
  'authenticated',
  OWNER,
  'select kind, pos_code from public.orphan_overrides order by kind, pos_code',
)
check(
  'and it is listed with the other orphan overrides',
  r.rows?.some((row) => row.kind === 'featured' && row.pos_code === 'temp-x'),
  r,
)
// Back to no choices, for what follows.
await db.exec(`
  delete from public.featured_products where true;
  delete from public.offers where title_ar <> 'قديم';
`)

// A second sync replaces everything and keeps the overrides.
r = await as(
  'service_role',
  null,
  `select public.start_product_sync('dataspace-api', 'v2', '${'b'.repeat(64)}', 1) as id`,
)
const sync2 = r.rows[0].id
await as(
  'service_role',
  null,
  `insert into public.product_import_rows values (${sync2}, 'milk', 'حليب جديد', 'dairy', 'piece', false, '{"kilo-14": 18}')`,
)
r = await as(
  'service_role',
  null,
  `select public.finish_product_sync(${sync2}) as result`,
)
check(
  'a new source replaces the products',
  r.rows?.[0]?.result?.products === 1,
  r,
)
r = await as(
  'authenticated',
  OWNER,
  'select branch_id, price from public.product_prices',
)
check(
  'a price that is not in the new sync is gone, the new price is in',
  r.rows?.length === 1 &&
    r.rows[0].branch_id === 'kilo-14' &&
    Number(r.rows[0].price) === 18,
  r,
)
r = await as(
  'authenticated',
  OWNER,
  'select pos_code, source, source_version from public.products',
)
check(
  'rows record source and version',
  r.rows?.length === 1 &&
    r.rows[0].source === 'dataspace-api' &&
    r.rows[0].source_version === 'v2',
  r,
)
r = await as(
  'authenticated',
  OWNER,
  'select count(*)::int as n from public.hidden_products',
)
check('overrides survive the replacement', r.rows?.[0]?.n === 2, r)
r = await as(
  'authenticated',
  OWNER,
  `select name, product_source from public.order_items join public.orders o on o.id = order_id where o.number = 'MH-1001'`,
)
check(
  'old orders keep their item names',
  r.rows?.[0]?.name === 'حليب' &&
    r.rows[0].product_source === 'stock-report-2026-11-29',
  r,
)

r = await as(
  'service_role',
  null,
  `select public.start_product_sync('x', 'y', '${'c'.repeat(64)}', 2) as id`,
)
const sync3 = r.rows[0].id
await as(
  'service_role',
  null,
  `insert into public.product_import_rows values (${sync3}, 'milk', 'x', 'dairy', 'piece', false, '{}')`,
)
r = await as(
  'service_role',
  null,
  `select public.finish_product_sync(${sync3})`,
)
check('an incomplete upload is refused', r.error === 'incomplete_upload', r)

// A rerun after a failed finish: the next start throws the unfinished sync away, rows and all.
r = await db.query(
  `select count(*)::int as n from public.product_import_rows where sync_id = ${sync3}`,
)
check('a failed finish leaves its upload behind', r.rows[0].n === 1)
r = await as(
  'service_role',
  null,
  `select public.start_product_sync('x', 'z', '${'d'.repeat(64)}', 0) as id`,
)
const sync4 = r.rows?.[0]?.id
r = await db.query(
  `select (select count(*)::int from public.product_sync_runs where status = 'uploading') as runs,
          (select count(*)::int from public.product_import_rows) as rows`,
)
check(
  'a rerun clears the unfinished sync and its rows',
  sync4 && r.rows[0].runs === 1 && r.rows[0].rows === 0,
  r.rows[0],
)

// ── Offer pictures: the storage bucket and the picture path of an offer ──────────────────────
const picture = (folder, extension = 'webp') =>
  `${folder}/${crypto.randomUUID()}.${extension}`
const upload = (sub, role, name, bucket = 'offer-images') =>
  as(
    role,
    sub,
    'insert into storage.objects (bucket_id, name) values ($1, $2)',
    [bucket, name],
  )

r = await db.query(
  `select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'offer-images'`,
)
check(
  'the offer-images bucket is public, takes 2 MB at most, and only WebP or JPEG',
  r.rows[0]?.public === true &&
    Number(r.rows[0].file_size_limit) === 2 * 1024 * 1024 &&
    JSON.stringify(r.rows[0].allowed_mime_types) ===
      '["image/webp","image/jpeg"]',
  r.rows,
)

r = await upload(MANAGER_K14, 'authenticated', picture('kilo-14'))
check('a manager uploads a picture to their own branch folder', !r.error, r)
r = await upload(MANAGER_K14, 'authenticated', picture('kilo-14', 'jpg'))
check('a JPEG is fine too', !r.error, r)
for (const [name, folder] of [
  ['another branch', 'al-mahamid'],
  ['the folder for every branch', 'all'],
  ['a folder that is not a branch', 'nowhere'],
]) {
  r = await upload(MANAGER_K14, 'authenticated', picture(folder))
  check(`a manager cannot upload to ${name}`, r.error, r)
}
r = await upload(OWNER, 'authenticated', picture('all'))
check('an owner uploads to the folder for every branch', !r.error, r)
r = await upload(OWNER, 'authenticated', picture('al-harazat'))
check('an owner uploads to any branch folder', !r.error, r)
r = await upload(OWNER, 'authenticated', picture('nowhere'))
check('an owner cannot make up a folder', r.error, r)
r = await upload(STRANGER, 'authenticated', picture('kilo-14'))
check('a login that is not staff cannot upload', r.error, r)
r = await upload(null, 'anon', picture('kilo-14'))
check('a visitor cannot upload', r.error, r)
for (const [name, file] of [
  ['a PNG name', `kilo-14/${crypto.randomUUID()}.png`],
  ['a name that is not a new id', 'kilo-14/banner.webp'],
  ['a deeper folder', `kilo-14/x/${crypto.randomUUID()}.webp`],
  ['no folder', `${crypto.randomUUID()}.webp`],
  ['a path that climbs up', `kilo-14/../all/${crypto.randomUUID()}.webp`],
]) {
  r = await upload(MANAGER_K14, 'authenticated', file)
  check(`a manager cannot upload ${name}`, r.error, r)
}
r = await upload(OWNER, 'authenticated', picture('all'), 'product-photos')
check('the policy opens no other bucket', r.error, r)
for (const [who, sub, role] of [
  ['an owner', OWNER, 'authenticated'],
  ['a manager', MANAGER_K14, 'authenticated'],
  ['a visitor', null, 'anon'],
]) {
  r = await as(role, sub, 'select count(*)::int as n from storage.objects')
  check(
    `${who} cannot list the files through the API (the public address needs no policy)`,
    r.rows?.[0]?.n === 0,
    r,
  )
  r = await as(
    role,
    sub,
    `with gone as (delete from storage.objects where bucket_id = 'offer-images' returning 1) select count(*)::int as n from gone`,
  )
  check(`${who} cannot delete a picture`, r.rows?.[0]?.n === 0, r)
  r = await as(
    role,
    sub,
    `with changed as (update storage.objects set name = name || 'x' where bucket_id = 'offer-images' returning 1) select count(*)::int as n from changed`,
  )
  check(`${who} cannot rename a picture`, r.rows?.[0]?.n === 0, r)
}

// save_offer and the picture path.
const mine = picture('kilo-14')
r = await saveOffer(
  await offerFor({ titleAr: 'عرض بصورة', image: mine }),
  MANAGER_K14,
)
const pictureOffer = r.rows?.[0]?.r?.id
check(
  'a manager saves an offer with a picture from their folder',
  pictureOffer,
  r,
)
r = (await publicSettings()).offers.find((offer) => offer.id === pictureOffer)
check('the public settings give the picture path', r?.image === mine, r)

for (const [name, image, sub, branchIds] of [
  [
    'another branch’s folder, for a manager',
    picture('al-mahamid'),
    MANAGER_K14,
    ['kilo-14'],
  ],
  [
    'the folder for every branch, for a manager',
    picture('all'),
    MANAGER_K14,
    ['kilo-14'],
  ],
  [
    'a folder that is not a branch, for an owner',
    picture('nowhere'),
    OWNER,
    ['kilo-14'],
  ],
  ['a web address', 'https://example.com/a.webp', OWNER, ['kilo-14']],
  [
    'a path that climbs up',
    `kilo-14/../${crypto.randomUUID()}.webp`,
    OWNER,
    ['kilo-14'],
  ],
  ['a PNG', `kilo-14/${crypto.randomUUID()}.png`, OWNER, ['kilo-14']],
  ['a number', 5, OWNER, ['kilo-14']],
  ['an empty text', '', OWNER, ['kilo-14']],
]) {
  r = await saveOffer(await offerFor({ branchIds, image }), sub)
  check(`save_offer refuses a picture: ${name}`, r.error === 'invalid_image', r)
}
r = await saveOffer(await offerFor({ items: ['nothing'], image: 'x' }))
check(
  'a bad product is reported before a bad picture',
  r.error === 'invalid_items',
  r,
)

r = await saveOffer(
  await offerFor({
    titleAr: 'عرض المالك',
    branchIds: null,
    image: picture('all'),
  }),
)
check(
  'an owner saves an offer for every branch with a picture from the folder "all"',
  r.rows?.[0]?.r?.saved,
  r,
)
r = await saveOffer(
  await offerFor({ titleAr: 'عرض فرع المالك', image: picture('kilo-14') }),
)
check('an owner may use a branch folder too', r.rows?.[0]?.r?.saved, r)

// Changing the offer: no "image" keeps the picture, null removes it, another path replaces it.
const keepOffer = (value) => saveOffer(value, MANAGER_K14)
const withoutImage = await offerFor({
  id: pictureOffer,
  titleAr: 'بلا ذكر للصورة',
})
delete withoutImage.image
r = await keepOffer(withoutImage)
check(
  'a save that does not mention the picture keeps it',
  r.rows?.[0]?.r?.saved,
  r,
)
r = (
  await db.query('select image from public.offers where id = $1', [
    pictureOffer,
  ])
).rows[0]
check('the picture is still there', r.image === mine, r)
const other = picture('kilo-14')
r = await keepOffer(await offerFor({ id: pictureOffer, image: other }))
r = (
  await db.query('select image from public.offers where id = $1', [
    pictureOffer,
  ])
).rows[0]
check('a new path replaces the picture', r.image === other, r)
r = await keepOffer(await offerFor({ id: pictureOffer, image: null }))
r = (
  await db.query('select image from public.offers where id = $1', [
    pictureOffer,
  ])
).rows[0]
check('null removes the picture', r.image === null, r)

// ── Stage E: products waiting for a price review, review decisions, hiding ──────────────────
await db.exec('delete from public.hidden_products where true')
r = await as(
  'service_role',
  null,
  `select public.start_product_sync('x', 'e', '${'e'.repeat(64)}', 3) as id`,
)
const syncE = r.rows[0].id
await as(
  'service_role',
  null,
  `insert into public.product_import_rows (sync_id, pos_code, name, category, unit, pickup_only, prices, needs_review) values
   (${syncE}, 'milk', 'حليب', 'dairy', 'piece', false, '{"kilo-14": 18}', false),
   (${syncE}, 'odd-price', 'منتج سعره غريب', 'dairy', 'piece', false, '{"kilo-14": 250}', true),
   (${syncE}, 'odd-two', 'منتج آخر', 'dairy', 'piece', false, '{"kilo-14": 90}', true)`,
)
r = await as(
  'service_role',
  null,
  `select public.finish_product_sync(${syncE}) as result`,
)
check(
  'a sync with products to review finishes',
  r.rows?.[0]?.result?.products === 3,
  r,
)
r = await as(
  'authenticated',
  OWNER,
  `select pos_code from public.products where needs_review order by pos_code`,
)
check(
  'the sync keeps the review mark',
  JSON.stringify(r.rows?.map((row) => row.pos_code)) ===
    '["odd-price","odd-two"]',
  r,
)
const orderOf = (code, phone) =>
  place(
    order({
      branchId: 'kilo-14',
      phone,
      items: [{ posCode: code, quantity: 1 }],
    }),
  )
r = await orderOf('odd-price', '0561000001')
check(
  'a price still waiting for review cannot be ordered',
  r.error === 'item_not_available',
  r,
)
r = await orderOf('milk', '0561000002')
check('a product with no mark is orderable', !r.error, r)

// Who may decide.
const decide = (sub, role, row) =>
  as(
    role,
    sub,
    `insert into public.product_reviews (pos_code, kind, decision, fixed_name, carton_answer)
     values ($1, $2, $3, $4, $5)
     on conflict (pos_code) do update set decision = excluded.decision,
       fixed_name = excluded.fixed_name, carton_answer = excluded.carton_answer`,
    [
      row.code,
      row.kind ?? 'price',
      row.decision,
      row.name ?? null,
      row.carton ?? null,
    ],
  )
r = await decide(MANAGER_K14, 'authenticated', {
  code: 'odd-price',
  decision: 'approved',
})
check('a manager cannot approve a price', r.error, r)
r = await decide(null, 'anon', { code: 'odd-price', decision: 'approved' })
check('a visitor cannot approve a price', r.error, r)
r = await decide(OWNER, 'authenticated', {
  code: 'odd-price',
  decision: 'fixed',
})
check(
  'a "fixed" decision must say what it fixed',
  r.error?.includes('product_reviews_fixed_says_what'),
  r,
)

// Approved: sold, and the database says who and when, whatever the client says.
r = await as(
  'authenticated',
  OWNER,
  `insert into public.product_reviews (pos_code, kind, decision, reviewed_by, reviewed_at)
   values ('odd-price', 'price', 'approved', '${MANAGER_K14}', '2001-01-01')`,
)
check('an owner approves a price', !r.error, r)
r = await db.query(
  `select reviewed_by, reviewed_at > now() - interval '1 minute' as fresh
   from public.product_reviews where pos_code = 'odd-price'`,
)
check(
  'the decision records the login that decided and the time, not what the client sent',
  r.rows[0]?.reviewed_by === OWNER && r.rows[0].fresh === true,
  r.rows,
)
r = await orderOf('odd-price', '0561000003')
check('an approved price can be ordered', !r.error, r)

// Fixed name: the order line carries the fixed name.
r = await decide(OWNER, 'authenticated', {
  code: 'odd-two',
  decision: 'fixed',
  name: 'منتج سعره صحيح',
})
check('an owner fixes a name', !r.error, r)
r = await orderOf('odd-two', '0561000004')
check('a fixed product can be ordered', !r.error, r)
r = await db.query(
  `select i.name from public.order_items i join public.orders o on o.id = i.order_id
   where i.pos_code = 'odd-two'`,
)
check(
  'its order line has the fixed name',
  r.rows[0]?.name === 'منتج سعره صحيح',
  r.rows,
)

// Hidden by a decision, and hidden in one branch.
r = await decide(OWNER, 'authenticated', {
  code: 'odd-price',
  decision: 'hidden',
})
r = await orderOf('odd-price', '0561000005')
check(
  'a hidden decision stops orders again',
  r.error === 'item_not_available',
  r,
)
r = await decide(OWNER, 'authenticated', {
  code: 'milk',
  kind: 'carton_count',
  decision: 'fixed',
  name: 'حليب حبة',
  carton: 'onePiece',
})
check('the carton answer is saved with the name it gives', !r.error, r)
r = await as('anon', null, 'select public.get_public_settings() as s')
check(
  'the public settings carry the decisions of the shop',
  r.rows?.[0]?.s?.reviews?.milk?.name === 'حليب حبة' &&
    r.rows[0].s.reviews['odd-price']?.decision === 'hidden',
  r.rows?.[0]?.s?.reviews,
)

// A new sync clears the mark when the data no longer asks for the review, and keeps the decisions.
r = await as(
  'service_role',
  null,
  `select public.start_product_sync('x', 'f', '${'f'.repeat(64)}', 1) as id`,
)
const syncF = r.rows[0].id
await as(
  'service_role',
  null,
  `insert into public.product_import_rows (sync_id, pos_code, name, category, unit, pickup_only, prices, needs_review) values
   (${syncF}, 'odd-price', 'منتج سعره غريب', 'dairy', 'piece', false, '{"kilo-14": 250}', false)`,
)
await as('service_role', null, `select public.finish_product_sync(${syncF})`)
r = await db.query(
  `select needs_review from public.products where pos_code = 'odd-price'`,
)
check(
  'a new sync can clear the review mark',
  r.rows[0]?.needs_review === false,
  r,
)
r = await db.query(
  `select count(*)::int as n from public.product_reviews where pos_code in ('odd-price', 'odd-two', 'milk')`,
)
check('decisions survive a sync', r.rows[0].n === 3, r)

// Hiding records who hid it, and only for the manager's own branch.
r = await as(
  'authenticated',
  MANAGER_K14,
  `insert into public.hidden_products (pos_code, branch_id) values ('odd-price', 'kilo-14')`,
)
check('a manager hides a product in their branch', !r.error, r)
r = await db.query(
  `select hidden_by from public.hidden_products where pos_code = 'odd-price'`,
)
check(
  'the hidden product records the login that hid it',
  r.rows[0]?.hidden_by === MANAGER_K14,
  r.rows,
)
r = await as(
  'authenticated',
  MANAGER_K14,
  `delete from public.hidden_products where pos_code = 'odd-price'`,
)
check('and shows it again', !r.error, r)

// "One piece" lifts pickup only when it came only from a kept carton count.
r = await as(
  'service_role',
  null,
  `select public.start_product_sync('x', 'g', '${'1'.repeat(64)}', 3) as id`,
)
const syncPack = r.rows[0].id
await as(
  'service_role',
  null,
  `insert into public.product_import_rows (sync_id, pos_code, name, category, unit, pickup_only, prices, needs_review, pickup_from_count) values
   (${syncPack}, 'big-pack', 'عبوة كبيرة 24 * 330 مل', 'beverages', 'piece', true, '{"al-mahamid": 60}', true, true),
   (${syncPack}, 'real-carton', 'ماء كرتون', 'beverages', 'carton', true, '{"al-mahamid": 60}', false, false),
   (${syncPack}, 'milk', 'حليب', 'dairy', 'piece', false, '{"al-mahamid": 30}', false, false)`,
)
r = await as(
  'service_role',
  null,
  `select public.finish_product_sync(${syncPack}) as result`,
)
check(
  'a sync with the carton mark finishes',
  r.rows?.[0]?.result?.products === 3,
  r,
)
const deliver = (code, phone) =>
  place(
    order({
      mode: 'delivery',
      distanceKm: 1,
      phone,
      items: [{ posCode: code, quantity: 1 }],
    }),
  )
await decide(OWNER, 'authenticated', {
  code: 'big-pack',
  decision: 'approved',
  kind: 'carton_count',
  carton: 'wholePack',
})
r = await deliver('big-pack', '0562000001')
check(
  'a whole pack stays pickup only in a delivery order',
  r.error === 'pickup_only_in_delivery',
  r,
)
await decide(OWNER, 'authenticated', {
  code: 'big-pack',
  decision: 'fixed',
  kind: 'carton_count',
  name: 'عبوة كبيرة 330 مل',
  carton: 'onePiece',
})
r = await deliver('big-pack', '0562000002')
check('"one piece" lets the pack go in a delivery order', !r.error, r)
await decide(OWNER, 'authenticated', {
  code: 'real-carton',
  decision: 'fixed',
  kind: 'carton_count',
  name: 'ماء',
  carton: 'onePiece',
})
r = await deliver('real-carton', '0562000003')
check(
  'a real carton stays pickup only, whatever the answer',
  r.error === 'pickup_only_in_delivery',
  r,
)

// ── Stage F: the Users screen ───────────────────────────────────────────────────────────────
const OWNER_2 = '00000000-0000-0000-0000-000000000004'
const NEW_MANAGER = '00000000-0000-0000-0000-000000000005'
await db.exec(`
  insert into auth.users values ('${OWNER_2}', 'o2@x', now()), ('${NEW_MANAGER}', 'new@x', null);
  update auth.users set last_sign_in_at = now() where id = '${OWNER}';
`)
const staffRow = async (id) =>
  (
    await db.query(
      'select role, branch_id, display_name, active, deleted_at from public.staff where user_id = $1',
      [id],
    )
  ).rows[0]
r = await as('authenticated', OWNER, 'select public.list_staff() as s')
check(
  'an owner lists the staff with their emails, owners first, and who they are',
  r.rows?.[0]?.s?.length === 2 &&
    r.rows[0].s[0].email === 'o@x' &&
    r.rows[0].s[0].isMe === true &&
    r.rows[0].s[0].signedIn === true &&
    r.rows[0].s[1].branchId === 'kilo-14',
  r,
)
for (const [role, sub, who] of [
  ['authenticated', MANAGER_K14, 'a manager'],
  ['authenticated', STRANGER, 'a login without a staff row'],
  ['anon', null, 'a visitor'],
]) {
  r = await as(role, sub, 'select public.list_staff() as s')
  check(`${who} cannot list the staff`, !!r.error, r)
  r = await as(
    role,
    sub,
    `select public.add_staff_member('${NEW_MANAGER}', 'x', 'kilo-14')`,
  )
  check(`${who} cannot add a manager`, !!r.error, r)
  r = await as(role, sub, `select public.set_staff_active('${OWNER}', false)`)
  check(`${who} cannot turn a login off`, !!r.error, r)
  r = await as(
    role,
    sub,
    `select public.set_staff_branch('${MANAGER_K14}', 'al-mahamid')`,
  )
  check(`${who} cannot move a manager`, !!r.error, r)
}
check(
  'nobody changed a staff row meanwhile',
  (await staffRow(OWNER)).active === true &&
    (await staffRow(MANAGER_K14)).branch_id === 'kilo-14',
)
r = await as(
  'authenticated',
  MANAGER_K14,
  `update public.staff set branch_id = 'al-mahamid' where user_id = '${MANAGER_K14}' returning 1`,
)
check(
  'a manager cannot change their own row directly',
  !!r.error || r.rows.length === 0,
  r,
)
r = await as(
  'authenticated',
  OWNER,
  `insert into public.staff (user_id, role) values ('${OWNER_2}', 'owner') returning 1`,
)
check(
  'even an owner cannot write the staff table directly (only through the functions)',
  !!r.error,
  r,
)

const addRefusals = [
  [NEW_MANAGER, '   ', 'kilo-14', 'invalid_name'],
  [NEW_MANAGER, 'ا'.repeat(61), 'kilo-14', 'invalid_name'],
  [NEW_MANAGER, 'سعيد', 'nowhere', 'unknown_branch'],
  ['00000000-0000-0000-0000-0000000000ff', 'سعيد', 'kilo-14', 'unknown_user'],
  [MANAGER_K14, 'سعيد', 'kilo-14', 'already_staff'],
]
for (const [id, name, branch, code] of addRefusals) {
  r = await as(
    'authenticated',
    OWNER,
    'select public.add_staff_member($1, $2, $3)',
    [id, name, branch],
  )
  check(`adding a manager is refused: ${code}`, r.error === code, r)
}
r = await as(
  'authenticated',
  OWNER,
  'select public.add_staff_member($1, $2, $3)',
  [NEW_MANAGER, '  سعيد  ', 'al-hamdaniyah'],
)
const added = await staffRow(NEW_MANAGER)
check(
  'an owner adds an invited manager to their branch, name trimmed, active',
  !r.error &&
    added?.role === 'manager' &&
    added.branch_id === 'al-hamdaniyah' &&
    added.display_name === 'سعيد' &&
    added.active,
  { r, added },
)
r = await as('authenticated', OWNER, 'select public.list_staff() as s')
check(
  'the new manager is listed as not signed in yet',
  r.rows?.[0]?.s?.find((row) => row.email === 'new@x')?.signedIn === false,
  r,
)

r = await as(
  'authenticated',
  OWNER,
  `select public.set_staff_branch('${NEW_MANAGER}', 'al-mahamid')`,
)
check(
  'an owner moves a manager to another branch',
  !r.error && (await staffRow(NEW_MANAGER)).branch_id === 'al-mahamid',
  r,
)
for (const [id, branch, code] of [
  [NEW_MANAGER, 'nowhere', 'unknown_branch'],
  [OWNER, 'kilo-14', 'not_a_manager'],
  ['00000000-0000-0000-0000-0000000000ff', 'kilo-14', 'unknown_staff'],
]) {
  r = await as(
    'authenticated',
    OWNER,
    'select public.set_staff_branch($1, $2)',
    [id, branch],
  )
  check(`moving a manager is refused: ${code}`, r.error === code, r)
}

r = await as(
  'authenticated',
  OWNER,
  `select public.set_staff_active('${OWNER}', false)`,
)
check(
  'an owner cannot turn themselves off',
  r.error === 'not_yourself' && (await staffRow(OWNER)).active,
  r,
)
r = await as(
  'authenticated',
  OWNER,
  `select public.set_staff_active('${NEW_MANAGER}', null)`,
)
check('turning off needs a clear on or off', r.error === 'invalid_request', r)
r = await as(
  'authenticated',
  OWNER,
  `select public.set_staff_active('${MANAGER_K14}', false)`,
)
check(
  'an owner turns a manager off',
  !r.error && (await staffRow(MANAGER_K14)).active === false,
  r,
)
r = await as(
  'authenticated',
  MANAGER_K14,
  'select count(*)::int as n from public.orders',
)
check('a manager who is off sees no orders any more', r.rows?.[0]?.n === 0, r)
const k14Order = (
  await db.query(
    `select id from public.orders where branch_id = 'kilo-14' limit 1`,
  )
).rows[0]?.id
r = await as(
  'authenticated',
  MANAGER_K14,
  `select public.set_order_status($1, 'confirmed', null)`,
  [k14Order],
)
check(
  'a manager who is off cannot change an order of their branch',
  !!k14Order && !!r.error,
  { k14Order, r },
)
r = await as(
  'authenticated',
  OWNER,
  `select public.set_staff_active('${MANAGER_K14}', true)`,
)
check(
  'an owner turns the manager on again',
  !r.error && (await staffRow(MANAGER_K14)).active === true,
  r,
)

// A second owner: owners can turn each other off, but never the last one who is on.
await db.exec(
  `insert into public.staff (user_id, role, display_name) values ('${OWNER_2}', 'owner', 'مالك 2')`,
)
r = await as(
  'authenticated',
  OWNER,
  `select public.set_staff_active('${OWNER_2}', false)`,
)
check(
  'an owner turns another owner off',
  !r.error && (await staffRow(OWNER_2)).active === false,
  r,
)
r = await as(
  'authenticated',
  OWNER_2,
  `select public.set_staff_active('${OWNER}', false)`,
)
check(
  'an owner who is off can do nothing',
  r.error === 'not_allowed' && (await staffRow(OWNER)).active,
  r,
)
await db.exec(
  `update public.staff set active = true where user_id = '${OWNER_2}'`,
)
await db.exec(
  `update public.staff set active = false where user_id = '${OWNER}'`,
)
r = await as(
  'authenticated',
  OWNER_2,
  `select public.set_staff_active('${OWNER}', true)`,
)
check(
  'an owner turns another owner on again',
  !r.error && (await staffRow(OWNER)).active,
  r,
)
r = await as(
  'authenticated',
  OWNER,
  `select public.set_staff_active('${OWNER_2}', false)`,
)
check('with two owners on, one can turn the other off', !r.error, r)
r = await as(
  'authenticated',
  OWNER_2,
  `select public.set_staff_active('${OWNER}', false)`,
)
check(
  'the owner who is off cannot turn the last one off',
  r.error === 'not_allowed',
  r,
)
await db.exec(
  `delete from public.staff where user_id in ('${OWNER_2}', '${NEW_MANAGER}')`,
)

// ── Offers belong to who made them ──────────────────────────────────────────────────────────
const MANAGER_K14_B = '00000000-0000-0000-0000-000000000006'
const OWNER_3 = '00000000-0000-0000-0000-000000000007'
const INVITED = '00000000-0000-0000-0000-000000000008'
await db.exec(`
  insert into auth.users values
    ('${MANAGER_K14_B}', 'm2@x.sa', now()), ('${OWNER_3}', 'o3@x.sa', now()), ('${INVITED}', 'inv@x.sa', null);
`)
// An empty list of products: what Kilo 14 sells has changed with the later syncs.
const k14OfferFor = (changes) =>
  offerFor({ branchIds: ['kilo-14'], items: [], ...changes })
const offerRow = async (id) =>
  (
    await db.query(
      'select title_ar, active, created_by, created_by_role from public.offers where id = $1',
      [id],
    )
  ).rows[0]
r = await saveOffer(
  await k14OfferFor({ titleAr: 'عرض المالك لكيلو 14', branchIds: ['kilo-14'] }),
)
const ownerK14Offer = r.rows?.[0]?.r?.id
check(
  'an offer an owner makes, even for one branch, is kept as the owner’s',
  (await offerRow(ownerK14Offer))?.created_by_role === 'owner' &&
    (await offerRow(ownerK14Offer)).created_by === OWNER,
  r,
)
const ownerOfferBefore = JSON.stringify(await offerRow(ownerK14Offer))
for (const [what, changes] of [
  ['change', { titleAr: 'تعديل المدير' }],
  ['pause', { titleAr: 'عرض المالك لكيلو 14', active: false }],
]) {
  r = await saveOffer(
    await k14OfferFor({
      id: ownerK14Offer,
      branchIds: ['kilo-14'],
      ...changes,
    }),
    MANAGER_K14,
  )
  check(
    `a manager cannot ${what} an owner’s offer for their own branch: owner_offer`,
    r.error === 'owner_offer',
    r,
  )
}
r = await as('authenticated', MANAGER_K14, 'select public.delete_offer($1)', [
  ownerK14Offer,
])
check(
  'a manager cannot delete an owner’s offer for their own branch',
  r.error === 'owner_offer',
  r,
)
r = await as(
  'authenticated',
  MANAGER_K14,
  `update public.offers set active = false where id = $1 returning 1`,
  [ownerK14Offer],
)
check('nor change it directly', !!r.error || r.rows.length === 0, r)
check(
  'the owner’s offer is unchanged',
  JSON.stringify(await offerRow(ownerK14Offer)) === ownerOfferBefore,
)
r = await as(
  'authenticated',
  MANAGER_K14,
  'select count(*)::int as n from public.offers where id = $1',
  [ownerK14Offer],
)
check('the manager still sees the owner’s offer', r.rows?.[0]?.n === 1, r)

r = await saveOffer(
  await k14OfferFor({ titleAr: 'عرض مدير كيلو 14', branchIds: ['kilo-14'] }),
  MANAGER_K14,
)
const managerK14Offer = r.rows?.[0]?.r?.id
check(
  'an offer a manager makes is kept as a manager’s, with who made it',
  (await offerRow(managerK14Offer))?.created_by_role === 'manager' &&
    (await offerRow(managerK14Offer)).created_by === MANAGER_K14,
  r,
)
r = await saveOffer(
  await k14OfferFor({
    id: managerK14Offer,
    titleAr: 'عرض مدير كيلو 14 (من المالك)',
    branchIds: ['kilo-14'],
  }),
)
check(
  'an owner changes a manager’s offer, and it stays the manager’s',
  r.rows?.[0]?.r?.saved &&
    (await offerRow(managerK14Offer)).title_ar ===
      'عرض مدير كيلو 14 (من المالك)' &&
    (await offerRow(managerK14Offer)).created_by_role === 'manager',
  r,
)
r = await saveOffer(
  await k14OfferFor({
    id: managerK14Offer,
    titleAr: 'عرض مدير كيلو 14',
    branchIds: ['kilo-14'],
    active: false,
  }),
  MANAGER_K14,
)
check(
  'the manager still pauses their own offer after the owner’s change',
  r.rows?.[0]?.r?.saved && (await offerRow(managerK14Offer)).active === false,
  r,
)

// ── Two managers on one branch ──────────────────────────────────────────────────────────────
r = await as(
  'authenticated',
  OWNER,
  'select public.add_staff_member($1, $2, $3)',
  [MANAGER_K14_B, 'مدير كيلو 14 الثاني', 'kilo-14'],
)
check('an owner adds a second manager to Kilo 14', !r.error, r)
const countAs = async (sub, table) =>
  (
    await as(
      'authenticated',
      sub,
      `select count(*)::int as n from public.${table}`,
    )
  ).rows?.[0]?.n
const ordersA = await countAs(MANAGER_K14, 'orders')
check(
  'two managers of one branch see the same orders',
  ordersA > 0 && ordersA === (await countAs(MANAGER_K14_B, 'orders')),
  { ordersA },
)
check(
  'and the same offers',
  (await countAs(MANAGER_K14, 'offers')) ===
    (await countAs(MANAGER_K14_B, 'offers')),
)
r = await saveOffer(
  await k14OfferFor({
    id: managerK14Offer,
    titleAr: 'عرض مدير كيلو 14',
    branchIds: ['kilo-14'],
    active: true,
  }),
  MANAGER_K14_B,
)
check(
  'the second manager changes an offer a manager of their branch made',
  r.rows?.[0]?.r?.saved && (await offerRow(managerK14Offer)).active === true,
  r,
)
r = await saveOffer(
  await k14OfferFor({ id: ownerK14Offer, branchIds: ['kilo-14'] }),
  MANAGER_K14_B,
)
check('but not the owner’s offer either', r.error === 'owner_offer', r)
// The second manager takes a step of an order; their name stays on it after they are deleted.
const k14Step = (
  await db.query(
    `update public.orders set status = 'new' where id = (select id from public.orders where branch_id = 'kilo-14' limit 1) returning id`,
  )
).rows[0]?.id
r = await as(
  'authenticated',
  MANAGER_K14_B,
  `select public.set_order_status($1, 'preparing', null)`,
  [k14Step],
)
check('the second manager takes a step of a Kilo 14 order', !r.error, r)

// ── Managers change nothing about any account ───────────────────────────────────────────────
for (const [what, sql] of [
  [
    'their own name',
    `select public.set_staff_name('${MANAGER_K14}', 'اسم جديد')`,
  ],
  [
    'another member’s name',
    `select public.set_staff_name('${MANAGER_K14_B}', 'اسم جديد')`,
  ],
  [
    'their own email',
    `select public.staff_email_for_change('${MANAGER_K14}', 'mine@x.com')`,
  ],
  [
    'another member’s email',
    `select public.staff_email_for_change('${OWNER}', 'mine@x.com')`,
  ],
  ['an account (delete)', `select public.delete_staff_member('${INVITED}')`],
  [
    'who is an owner',
    `select public.add_staff_member('${INVITED}', 'x', null, 'owner')`,
  ],
]) {
  r = await as('authenticated', MANAGER_K14, sql)
  check(`a manager cannot change ${what}`, r.error === 'not_allowed', r)
}
r = await as(
  'authenticated',
  MANAGER_K14,
  `update public.staff set display_name = 'x' where user_id = '${MANAGER_K14}' returning 1`,
)
check('nor their own name directly', !!r.error || r.rows.length === 0, r)
for (const sql of [
  `select public.set_staff_name('${MANAGER_K14}', 'x')`,
  `select public.delete_staff_member('${MANAGER_K14}')`,
  `select public.staff_email_for_change('${MANAGER_K14}', 'a@b.co')`,
  'select public.staff_names()',
]) {
  r = await as('anon', null, sql)
  check(`a visitor cannot call ${sql.slice(14, 40)}…`, !!r.error, r)
}

// ── Names ───────────────────────────────────────────────────────────────────────────────────
r = await as(
  'authenticated',
  OWNER,
  `select public.set_staff_name('${MANAGER_K14_B}', '  سالم  ')`,
)
check(
  'an owner changes a member’s name, trimmed',
  !r.error && (await staffRow(MANAGER_K14_B)).display_name === 'سالم',
  r,
)
r = await as(
  'authenticated',
  OWNER,
  `select public.set_staff_name('${OWNER}', 'أحمد')`,
)
check('an owner changes their own name', !r.error, r)
for (const [id, name, code] of [
  [MANAGER_K14_B, '  ', 'invalid_name'],
  [MANAGER_K14_B, 'ا'.repeat(61), 'invalid_name'],
  [STRANGER, 'سالم', 'unknown_staff'],
]) {
  r = await as('authenticated', OWNER, 'select public.set_staff_name($1, $2)', [
    id,
    name,
  ])
  check(`changing a name is refused: ${code}`, r.error === code, r)
}

// ── Email changes (the Edge Function asks first) ────────────────────────────────────────────
r = await as(
  'authenticated',
  OWNER,
  'select public.add_staff_member($1, $2, $3)',
  [INVITED, 'مدعو', 'al-mahamid'],
)
for (const [id, email, code] of [
  [MANAGER_K14_B, 'not an email', 'invalid_email'],
  [MANAGER_K14_B, 'M2@x.sa', 'same_email'],
  [MANAGER_K14_B, 'inv@x.sa', 'email_taken'],
  [INVITED, 'new-address@x.com', 'not_signed_in'],
  [STRANGER, 'new-address@x.com', 'unknown_staff'],
]) {
  r = await as(
    'authenticated',
    OWNER,
    'select public.staff_email_for_change($1, $2)',
    [id, email],
  )
  check(`an email change is refused: ${code}`, r.error === code, r)
}
r = await as(
  'authenticated',
  OWNER,
  'select public.staff_email_for_change($1, $2) as e',
  [MANAGER_K14_B, 'salem@x.com'],
)
check(
  'an owner may change a member’s email: the current one comes back',
  r.rows?.[0]?.e === 'm2@x.sa',
  r,
)
// The Edge Function then moves the login (admin API) and records it with the owner's login.
r = await as(
  'authenticated',
  OWNER,
  'select public.record_staff_email_change($1, $2, $3)',
  [MANAGER_K14_B, 'm2@x.sa', 'salem@x.com'],
)
check(
  'the history is not written before the login really has the new email',
  r.error === 'invalid_request',
  r,
)
await db.exec(
  `update auth.users set email = 'salem@x.com' where id = '${MANAGER_K14_B}'`,
)
r = await as(
  'authenticated',
  MANAGER_K14,
  'select public.record_staff_email_change($1, $2, $3)',
  [MANAGER_K14_B, 'm2@x.sa', 'salem@x.com'],
)
check('a manager cannot write the history', r.error === 'not_allowed', r)
r = await as(
  'authenticated',
  OWNER,
  'select public.record_staff_email_change($1, $2, $3)',
  [MANAGER_K14_B, 'm2@x.sa', 'Salem@x.com'],
)
const historyOf = async (id) =>
  (
    await db.query(
      'select change, old_value, new_value, changed_by from public.staff_changes where user_id = $1 order by id',
      [id],
    )
  ).rows
check(
  'an owner records the email change: who, old and new',
  !r.error &&
    JSON.stringify((await historyOf(MANAGER_K14_B)).at(-1)) ===
      JSON.stringify({
        change: 'email',
        old_value: 'm2@x.sa',
        new_value: 'salem@x.com',
        changed_by: OWNER,
      }),
  { r, history: await historyOf(MANAGER_K14_B) },
)
r = await as('authenticated', OWNER, 'select public.list_staff() as s')
check(
  'the list shows the new email at once',
  r.rows?.[0]?.s?.find((row) => row.userId === MANAGER_K14_B)?.email ===
    'salem@x.com',
  r,
)

// ── Deleting: only an account that is off ───────────────────────────────────────────────────
r = await as(
  'authenticated',
  OWNER,
  `select public.delete_staff_member('${MANAGER_K14_B}')`,
)
check(
  'an account that is on cannot be deleted: still_active',
  r.error === 'still_active' && !(await staffRow(MANAGER_K14_B)).deleted_at,
  r,
)
r = await as(
  'authenticated',
  OWNER,
  `select public.delete_staff_member('${OWNER}')`,
)
check('an owner cannot delete themselves', r.error === 'not_yourself', r)
r = await as(
  'authenticated',
  OWNER,
  `select public.set_staff_active('${MANAGER_K14_B}', false)`,
)
check('an owner turns that account off, then deletes it', !r.error, r)
r = await as(
  'authenticated',
  OWNER,
  `select public.delete_staff_member('${MANAGER_K14_B}')`,
)
const deletedRow = (
  await db.query(
    'select active, deleted_at, display_name from public.staff where user_id = $1',
    [MANAGER_K14_B],
  )
).rows[0]
check(
  'deleting keeps the row (for history), off and marked deleted',
  !r.error &&
    deletedRow?.active === false &&
    deletedRow.deleted_at &&
    deletedRow.display_name === 'سالم',
  { r, deletedRow },
)
check(
  'the deleted account sees nothing and can do nothing',
  (await countAs(MANAGER_K14_B, 'orders')) === 0 &&
    (await saveOffer(await k14OfferFor({}), MANAGER_K14_B)).error ===
      'not_allowed',
)
for (const [what, sql] of [
  [
    'turned on again',
    `select public.set_staff_active('${MANAGER_K14_B}', true)`,
  ],
  ['deleted again', `select public.delete_staff_member('${MANAGER_K14_B}')`],
  ['renamed', `select public.set_staff_name('${MANAGER_K14_B}', 'x')`],
  ['moved', `select public.set_staff_branch('${MANAGER_K14_B}', 'al-mahamid')`],
  [
    'given a new email',
    `select public.staff_email_for_change('${MANAGER_K14_B}', 'z@x.com')`,
  ],
]) {
  r = await as('authenticated', OWNER, sql)
  check(`a deleted account cannot be ${what}`, r.error === 'unknown_staff', r)
}
r = await as('authenticated', OWNER, 'select public.list_staff() as s')
const listed = r.rows?.[0]?.s ?? []
check(
  'the list shows the deleted account last, without its email',
  listed.at(-1)?.userId === MANAGER_K14_B &&
    listed.at(-1).deletedAt &&
    listed.at(-1).email === null,
  listed,
)
r = await as(
  'authenticated',
  MANAGER_K14,
  `select h.changed_by, public.staff_names() ->> h.changed_by::text as name
   from public.order_status_history h
   where h.order_id = $1 and h.to_status = 'preparing'`,
  [k14Step],
)
check(
  'the order’s history still shows the deleted manager’s name',
  r.rows?.[0]?.changed_by === MANAGER_K14_B && r.rows[0].name === 'سالم',
  r,
)
check(
  'and their offer still names its maker',
  (await offerRow(managerK14Offer)).created_by === MANAGER_K14,
)

// ── Owners add owners; the last owner who is on stays ───────────────────────────────────────
r = await as(
  'authenticated',
  OWNER,
  'select public.add_staff_member($1, $2, $3, $4)',
  [OWNER_3, 'المالك الثاني', 'kilo-14', 'owner'],
)
check(
  'an owner adds another owner, who has no branch',
  !r.error &&
    (await staffRow(OWNER_3)).role === 'owner' &&
    (await staffRow(OWNER_3)).branch_id === null,
  r,
)
r = await as(
  'authenticated',
  OWNER,
  'select public.add_staff_member($1, $2, $3, $4)',
  [STRANGER, 'x', 'kilo-14', 'boss'],
)
check('a role that does not exist is refused', r.error === 'invalid_role', r)
r = await as(
  'authenticated',
  OWNER_3,
  'select count(*)::int as n from public.orders',
)
check(
  'the new owner sees every branch’s orders',
  r.rows?.[0]?.n ===
    (await db.query('select count(*)::int as n from public.orders')).rows[0].n,
  r,
)
r = await as(
  'authenticated',
  OWNER_3,
  `select public.set_staff_active('${OWNER}', false)`,
)
check('the new owner turns the first owner off', !r.error, r)
for (const sql of [
  `select public.set_staff_active('${OWNER_3}', false)`,
  `select public.delete_staff_member('${OWNER_3}')`,
]) {
  r = await as('authenticated', OWNER_3, sql)
  check(
    `the last owner who is on cannot ${sql.includes('delete') ? 'delete' : 'turn off'} themselves`,
    r.error === 'not_yourself',
    r,
  )
}
r = await as(
  'authenticated',
  OWNER,
  `select public.delete_staff_member('${OWNER_3}')`,
)
check(
  'an owner who is off cannot delete the last one who is on',
  r.error === 'not_allowed' && !(await staffRow(OWNER_3)).deleted_at,
  r,
)
r = await as(
  'authenticated',
  OWNER_3,
  `select public.set_staff_active('${OWNER}', true)`,
)
check('the first owner is turned on again', !r.error, r)
r = await as(
  'authenticated',
  OWNER,
  `select public.set_staff_active('${OWNER_3}', false)`,
)
r = await as(
  'authenticated',
  OWNER,
  `select public.delete_staff_member('${OWNER_3}')`,
)
check(
  'an owner deletes another owner who is off',
  !r.error && !!(await staffRow(OWNER_3)).deleted_at,
  r,
)

// ── The history of staff changes ────────────────────────────────────────────────────────────
check(
  'every change of an account is in the history, with who made it',
  JSON.stringify(
    (await historyOf(MANAGER_K14_B)).map((row) => [row.change, row.changed_by]),
  ) ===
    JSON.stringify([
      ['added', OWNER],
      ['name', OWNER],
      ['email', OWNER],
      ['off', OWNER],
      ['deleted', OWNER],
    ]),
  await historyOf(MANAGER_K14_B),
)
check(
  'a name change keeps the old and the new name',
  (await historyOf(MANAGER_K14_B)).find((row) => row.change === 'name')
    ?.new_value === 'سالم',
)
check(
  'an owner added as owner, turned off and on, is in the history too',
  JSON.stringify((await historyOf(OWNER_3)).map((row) => row.change)) ===
    JSON.stringify(['added', 'off', 'deleted']) &&
    (await historyOf(OWNER)).some((row) => row.change === 'on'),
  { owner3: await historyOf(OWNER_3), owner: await historyOf(OWNER) },
)
r = await as(
  'authenticated',
  OWNER,
  'select count(*)::int as n from public.staff_changes',
)
check('owners read the history', r.rows?.[0]?.n > 0, r)
r = await as(
  'authenticated',
  MANAGER_K14,
  'select count(*)::int as n from public.staff_changes',
)
check('managers do not', !!r.error || r.rows?.[0]?.n === 0, r)
r = await as('anon', null, 'select count(*) from public.staff_changes')
check('visitors do not', !!r.error, r)
for (const sql of [
  `insert into public.staff_changes (user_id, change) values ('${OWNER}', 'name')`,
  'delete from public.staff_changes where true',
  `select public.log_staff_change('${OWNER}', 'name', null, null)`,
]) {
  r = await as('authenticated', OWNER, sql)
  check(
    `nobody writes the history directly: ${sql.slice(0, 30)}…`,
    !!r.error,
    r,
  )
}

await db.exec(
  `update public.staff set display_name = '' where user_id = '${OWNER}'`,
)

// ── Delivery drivers, payments and tracking (13 Dec 2026) ───────────────────────────────────
const DRIVER_MH = '00000000-0000-0000-0000-000000000009'
const DRIVER_K14 = '00000000-0000-0000-0000-000000000010'
await db.exec(`
  insert into auth.users (id, email) values ('${DRIVER_MH}', 'd1@x.sa'), ('${DRIVER_K14}', 'd2@x.sa');
  update public.branches set delivers = true, minimum_order = 0, free_from = null
    where id in ('al-mahamid', 'kilo-14');
  -- Earlier orders out of the spam limits' last 10 minutes.
  update public.orders set created_at = created_at - interval '1 hour'
    where created_at > now() - interval '1 hour';
`)
// A product each branch sells and may sell for delivery.
const itemFor = async (branch) =>
  (
    await db.query(
      `select p.pos_code from public.products p
       join public.product_prices pp on pp.pos_code = p.pos_code and pp.branch_id = $1 and pp.in_stock
       where not p.pickup_only and not p.needs_review
         and not exists (select 1 from public.hidden_products h where h.pos_code = p.pos_code and h.branch_id = $1)
         and not exists (select 1 from public.product_reviews r where r.pos_code = p.pos_code and r.decision = 'hidden')
       order by p.pos_code limit 1`,
      [branch],
    )
  ).rows[0]?.pos_code
const mhItem = await itemFor('al-mahamid')
// The last sync left Kilo 14 nothing to sell: it gets the same product.
await db.query(
  `insert into public.product_prices (pos_code, branch_id, price, in_stock, source, source_version)
   select pos_code, 'kilo-14', 20, true, source, source_version from public.products
   where pos_code = $1 on conflict do nothing`,
  [mhItem],
)
const k14Item = await itemFor('kilo-14')
check('the driver checks have products to order', !!mhItem && !!k14Item, {
  mhItem,
  k14Item,
})
let driverPhone = 0
const placeFor = async (branch, mode = 'delivery', extra = {}) => {
  driverPhone += 1
  const result = await place(
    order({
      branchId: branch,
      mode,
      phone: `05590000${String(driverPhone).padStart(2, '0')}`,
      name: 'زبون التوصيل',
      district: 'حي السلامة',
      notes: 'البوابة الخلفية',
      locationUrl: 'https://www.google.com/maps?q=21.5,39.2',
      items: [
        { posCode: branch === 'kilo-14' ? k14Item : mhItem, quantity: 1 },
      ],
      ...extra,
    }),
  )
  return result.rows?.[0]?.result ?? result
}
const orderByNumber = async (number) =>
  (await db.query('select * from public.orders where number = $1', [number]))
    .rows[0]
const asDriver = (sub, sql, params) => as('authenticated', sub, sql, params)
const driverView = async (sub) =>
  (await asDriver(sub, 'select public.driver_orders() as r')).rows?.[0]?.r
const PERSONAL = ['customerName', 'customerPhone', 'locationUrl', 'notes']

// Making drivers: owners only, always with a branch; drivers are never moved.
r = await as(
  'authenticated',
  OWNER,
  `select public.add_staff_member('${DRIVER_MH}', 'مندوب المحاميد', 'al-mahamid', 'driver')`,
)
const driverRow = await staffRow(DRIVER_MH)
check(
  'an owner makes a driver for a branch',
  !r.error &&
    driverRow?.role === 'driver' &&
    driverRow.branch_id === 'al-mahamid',
  { r, driverRow },
)
r = await as(
  'authenticated',
  OWNER,
  `select public.add_staff_member('${STRANGER}', 'مندوب', null, 'driver')`,
)
check('a driver needs a branch', r.error === 'unknown_branch', r)
r = await as(
  'authenticated',
  MANAGER_K14,
  `select public.add_staff_member('${DRIVER_K14}', 'مندوب', 'kilo-14', 'driver')`,
)
check('a manager cannot make a driver', r.error === 'not_allowed', r)
r = await as(
  'authenticated',
  OWNER,
  `select public.set_staff_branch('${DRIVER_MH}', 'kilo-14')`,
)
check('a driver is not moved to another branch', r.error === 'not_a_manager', r)

// Each delivery order goes to its branch's driver; pickup orders and branches without one: none.
const mh1 = await placeFor('al-mahamid')
const mh1Row = await orderByNumber(mh1.number)
check(
  'a delivery order goes to the branch’s driver, and place_order gives its tracking token',
  mh1Row?.driver_id === DRIVER_MH &&
    /^[0-9a-f]{64}$/.test(mh1.trackingToken ?? '') &&
    mh1.trackingToken === mh1Row.tracking_token,
  { mh1, mh1Row },
)
const mhPickup = await placeFor('al-mahamid', 'pickup')
check(
  'a pickup order has no driver',
  (await orderByNumber(mhPickup.number))?.driver_id === null,
  mhPickup,
)
const k1 = await placeFor('kilo-14')
check(
  'a delivery order of a branch without a driver waits without one',
  (await orderByNumber(k1.number))?.driver_id === null,
  k1,
)
r = await as(
  'authenticated',
  OWNER,
  `select public.add_staff_member('${DRIVER_K14}', 'مندوب كيلو 14', 'kilo-14', 'driver')`,
)
check(
  'the waiting order goes to the branch’s new driver',
  !r.error && (await orderByNumber(k1.number))?.driver_id === DRIVER_K14,
  r,
)
check(
  'two tracking tokens are never the same',
  mh1.trackingToken !== (await orderByNumber(k1.number)).tracking_token,
)

// The panel's own queries (src/lib/backend/adminSupabase.js, columns from panelQueries.js), as
// PostgREST runs them for each role: the open orders list, the "new" badge, an order's items and
// steps, the drivers, the day's payments and the staff names. Owners and managers get their
// orders with the customer's details; a driver gets nothing from any of them.
const openList = `select ${ORDER_COLUMNS} from public.orders
  where status in (${OPEN_STATUSES.map((status) => `'${status}'`).join(', ')})
  order by created_at desc limit 200`
const panelView = async (sub) => {
  const run = (sql) => as('authenticated', sub, sql)
  const list = await run(openList)
  const k1Id = (await orderByNumber(k1.number)).id
  return {
    list,
    newCount: await run(
      `select count(*)::int as n from public.orders where status = 'new'`,
    ),
    items: await run(
      `select ${ORDER_ITEM_COLUMNS} from public.order_items where order_id = '${k1Id}' order by id`,
    ),
    history: await run(
      `select ${ORDER_HISTORY_COLUMNS} from public.order_status_history where order_id = '${k1Id}' order by changed_at`,
    ),
    drivers: await run('select public.list_branch_drivers() as r'),
    payments: await run('select public.payments_summary(null) as r'),
    names: await run('select public.staff_names() as r'),
  }
}
const withDetails = (rows, number) =>
  rows?.find(
    (row) =>
      row.number === number &&
      row.customer_name &&
      /^9665\d{8}$/.test(row.customer_phone ?? ''),
  )
const ownerPanel = await panelView(OWNER)
check(
  'the panel’s order list works for an owner: every branch, with the customer’s details and the driver',
  !ownerPanel.list.error &&
    withDetails(ownerPanel.list.rows, mh1.number)?.driver_id === DRIVER_MH &&
    withDetails(ownerPanel.list.rows, k1.number)?.driver_id === DRIVER_K14,
  ownerPanel.list,
)
const managerPanel = await panelView(MANAGER_K14)
check(
  'the panel’s order list works for a manager: their branch only, with the customer’s details',
  !managerPanel.list.error &&
    !!withDetails(managerPanel.list.rows, k1.number) &&
    managerPanel.list.rows.every((row) => row.branch_id === 'kilo-14'),
  managerPanel.list,
)
for (const [who, view] of [
  ['an owner', ownerPanel],
  ['a manager', managerPanel],
]) {
  check(
    `the panel’s badge, items, steps, drivers, payments and names work for ${who}`,
    view.newCount.rows?.[0]?.n > 0 &&
      view.items.rows?.length > 0 &&
      view.history.rows?.length > 0 &&
      view.drivers.rows?.[0]?.r?.some((d) => d.userId === DRIVER_K14) &&
      Array.isArray(view.payments.rows?.[0]?.r?.branches) &&
      typeof view.names.rows?.[0]?.r === 'object',
    view,
  )
}
const driverPanel = await panelView(DRIVER_MH)
check(
  'a driver gets nothing from the panel’s queries: no orders, items or steps, and its functions refuse',
  driverPanel.list.rows?.length === 0 &&
    driverPanel.newCount.rows?.[0]?.n === 0 &&
    driverPanel.items.rows?.length === 0 &&
    driverPanel.history.rows?.length === 0 &&
    driverPanel.drivers.error === 'not_allowed' &&
    driverPanel.payments.error === 'not_allowed' &&
    driverPanel.names.error === 'not_allowed',
  driverPanel,
)
const strangerPanel = await panelView(STRANGER)
check(
  'a login that is not staff gets no orders, and list_branch_drivers says so (the panel shows “no access”, not “no orders”)',
  strangerPanel.list.rows?.length === 0 &&
    strangerPanel.drivers.error === 'not_allowed',
  strangerPanel,
)
r = await as('anon', null, openList)
check('visitors cannot read the order list at all', !!r.error, r)

// A driver reads nothing through the tables, and the panel's functions refuse them.
for (const table of [
  'orders',
  'order_items',
  'order_status_history',
  'order_payments',
  'products',
  'product_prices',
  'staff_changes',
  'hidden_products',
]) {
  r = await asDriver(
    DRIVER_MH,
    `select count(*)::int as n from public.${table}`,
  )
  const n = r.rows?.[0]?.n
  // hidden_products is public (the shop applies it), like every visitor sees it.
  check(
    `a driver reads no ${table}`,
    table === 'hidden_products' ? !r.error : !!r.error || n === 0,
    r,
  )
}
r = await asDriver(DRIVER_MH, 'select count(*)::int as n from public.staff')
check('a driver reads only their own staff row', r.rows?.[0]?.n === 1, r)
for (const [sql, code] of [
  ['select public.list_staff()', 'not_allowed'],
  ['select public.staff_names()', 'not_allowed'],
  ['select public.list_branch_drivers()', 'not_allowed'],
  ['select public.payments_summary(null)', 'not_allowed'],
  [`select public.hand_over_cash('al-mahamid', '${DRIVER_MH}')`, 'not_allowed'],
  [
    `select public.set_order_status('${mh1Row.id}', 'preparing')`,
    'order_not_found',
  ],
  [
    `select public.save_branch_settings('al-mahamid', '{}'::jsonb)`,
    'not_allowed',
  ],
]) {
  r = await asDriver(DRIVER_MH, sql)
  check(`a driver is refused: ${sql.slice(14, 50)}`, r.error === code, r)
}

// Each driver sees only their branch's orders given to them, with the customer while it is open.
let driverScreen = await driverView(DRIVER_MH)
let driverOrder = driverScreen?.orders?.find((o) => o.number === mh1.number)
check(
  'a driver sees their order with the customer’s details while it is open',
  driverScreen?.branchId === 'al-mahamid' &&
    driverScreen.name === 'مندوب المحاميد' &&
    driverOrder?.customerPhone === '966559000001' &&
    driverOrder.customerName === 'زبون التوصيل' &&
    driverOrder.locationUrl?.startsWith('https://www.google.com/maps') &&
    driverOrder.notes === 'البوابة الخلفية' &&
    driverOrder.itemCount === 1,
  driverScreen,
)
check(
  'a driver sees no pickup order and no order of another branch',
  !driverScreen?.orders?.some((o) =>
    [mhPickup.number, k1.number].includes(o.number),
  ),
  driverScreen,
)
check(
  'the other branch’s driver sees only theirs',
  JSON.stringify(
    (await driverView(DRIVER_K14))?.orders?.map((o) => o.number),
  ) === JSON.stringify([k1.number]),
  await driverView(DRIVER_K14),
)
r = await as('authenticated', MANAGER_K14, 'select public.driver_orders()')
check('a manager is not a driver', r.error === 'not_allowed', r)
r = await as('anon', null, 'select public.driver_orders()')
check('a visitor cannot ask for a driver’s orders', !!r.error, r)
const k1Row = await orderByNumber(k1.number)
r = await asDriver(DRIVER_MH, `select public.driver_pick_up('${k1Row.id}')`)
check(
  'a driver cannot pick up another branch’s order',
  r.error === 'order_not_found',
  r,
)
r = await asDriver(DRIVER_K14, `select public.driver_pick_up('${mh1Row.id}')`)
check(
  'nor can the other driver take this one',
  r.error === 'order_not_found',
  r,
)
const mhPickupRow = await orderByNumber(mhPickup.number)
r = await asDriver(
  DRIVER_MH,
  `select public.driver_pick_up('${mhPickupRow.id}')`,
)
check(
  'a driver cannot pick up a pickup order',
  r.error === 'order_not_found',
  r,
)

// Only the driver's steps, in order.
r = await asDriver(
  DRIVER_MH,
  `select public.driver_deliver('${mh1Row.id}', 'cash', 33)`,
)
check(
  'not delivered before it was picked up',
  r.error === 'step_not_allowed',
  r,
)
r = await asDriver(
  DRIVER_MH,
  `select public.driver_fail('${mh1Row.id}', 'no_answer', null)`,
)
check('not failed before it was picked up', r.error === 'step_not_allowed', r)
r = await asDriver(DRIVER_MH, `select public.driver_pick_up('${mh1Row.id}')`)
const lastStep = async (id) =>
  (
    await db.query(
      'select * from public.order_status_history where order_id = $1 order by id desc limit 1',
      [id],
    )
  ).rows[0]
let step = await lastStep(mh1Row.id)
check(
  '"picked up from the branch" puts the order on its way, in the history with the driver',
  !r.error &&
    (await orderByNumber(mh1.number)).status === 'out_for_delivery' &&
    step.to_status === 'out_for_delivery' &&
    step.from_status === 'new' &&
    step.changed_by === DRIVER_MH,
  { r, step },
)
r = await asDriver(DRIVER_MH, `select public.driver_pick_up('${mh1Row.id}')`)
check('it cannot be picked up twice', r.error === 'step_not_allowed', r)
for (const [args, code] of [
  [`'bitcoin', 33`, 'invalid_payment'],
  [`null, 33`, 'invalid_payment'],
  [`'cash', 0`, 'invalid_amount'],
  [`'cash', -5`, 'invalid_amount'],
  [`'cash', 10.005`, 'invalid_amount'],
  [`'cash', null`, 'invalid_amount'],
  [`'card', 100001`, 'invalid_amount'],
]) {
  r = await asDriver(
    DRIVER_MH,
    `select public.driver_deliver('${mh1Row.id}', ${args})`,
  )
  check(`a delivery with (${args}) is refused`, r.error === code, r)
}
for (const [args, code] of [
  [`'lost', null`, 'invalid_reason'],
  [`null, null`, 'invalid_reason'],
  [`'other', null`, 'reason_required'],
  [`'other', '   '`, 'reason_required'],
  [`'other', '${'x'.repeat(201)}'`, 'reason_required'],
]) {
  r = await asDriver(
    DRIVER_MH,
    `select public.driver_fail('${mh1Row.id}', ${args})`,
  )
  check(
    `a failed delivery with (${args.slice(0, 20)}) is refused`,
    r.error === code,
    r,
  )
}
r = await asDriver(
  DRIVER_MH,
  `select public.driver_fail('${mh1Row.id}', 'no_answer', null)`,
)
step = await lastStep(mh1Row.id)
check(
  '"could not deliver" returns the order to the branch, with the reason and the driver',
  !r.error &&
    (await orderByNumber(mh1.number)).status === 'delivery_failed' &&
    step.reason === 'no_answer' &&
    step.changed_by === DRIVER_MH,
  { r, step },
)
driverScreen = await driverView(DRIVER_MH)
driverOrder = driverScreen?.orders?.find((o) => o.number === mh1.number)
check(
  'after a failed delivery the driver keeps only the number, district, total, paid and time',
  driverOrder?.status === 'delivery_failed' &&
    driverOrder.district === 'حي السلامة' &&
    PERSONAL.every((key) => !(key in driverOrder)) &&
    !JSON.stringify(driverOrder).includes('9665'),
  driverOrder,
)
r = await asDriver(DRIVER_MH, `select public.driver_pick_up('${mh1Row.id}')`)
check('a failed order is the branch’s now', r.error === 'step_not_allowed', r)

// The branch sends it out again: the driver sees the customer again and delivers it.
r = await as(
  'authenticated',
  OWNER,
  `select public.set_order_status('${mh1Row.id}', 'out_for_delivery')`,
)
check(
  'a failed delivery cannot jump straight back on the way',
  r.error === 'step_not_allowed',
  r,
)
r = await as(
  'authenticated',
  OWNER,
  `select public.set_order_status('${mh1Row.id}', 'preparing')`,
)
check('the branch returns a failed delivery to preparing', !r.error, r)
driverOrder = (await driverView(DRIVER_MH))?.orders?.find(
  (o) => o.number === mh1.number,
)
check(
  'open again, the driver sees the customer again',
  driverOrder?.customerPhone === '966559000001',
  driverOrder,
)
await asDriver(DRIVER_MH, `select public.driver_pick_up('${mh1Row.id}')`)
r = await asDriver(
  DRIVER_MH,
  `select public.driver_deliver('${mh1Row.id}', 'cash', 50)`,
)
const paymentOf = async (orderId) =>
  (
    await db.query('select * from public.order_payments where order_id = $1', [
      orderId,
    ])
  ).rows[0]
let paid = await paymentOf(mh1Row.id)
check(
  '"delivered" records the cash paid: method, amount, driver, time',
  !r.error &&
    (await orderByNumber(mh1.number)).status === 'delivered' &&
    paid?.method === 'cash' &&
    Number(paid.amount) === 50 &&
    paid.driver_id === DRIVER_MH &&
    paid.recorded_by === DRIVER_MH &&
    paid.order_number === mh1.number &&
    paid.recorded_at &&
    paid.handed_over_at === null,
  { r, paid },
)
driverScreen = await driverView(DRIVER_MH)
driverOrder = driverScreen?.orders?.find((o) => o.number === mh1.number)
check(
  'once delivered the driver keeps no customer details, only what was paid',
  driverOrder?.status === 'delivered' &&
    PERSONAL.every((key) => !(key in driverOrder)) &&
    driverOrder.paid?.method === 'cash' &&
    Number(driverOrder.paid.amount) === 50,
  driverOrder,
)
r = await asDriver(
  DRIVER_MH,
  `select public.driver_deliver('${mh1Row.id}', 'cash', 50)`,
)
check(
  'a delivered order cannot be delivered again',
  r.error === 'step_not_allowed',
  r,
)

const mh2 = await placeFor('al-mahamid', 'delivery', { paid: 'card' })
const mh2Row = await orderByNumber(mh2.number)
await asDriver(DRIVER_MH, `select public.driver_pick_up('${mh2Row.id}')`)
r = await asDriver(
  DRIVER_MH,
  `select public.driver_deliver('${mh2Row.id}', 'card', 33.5)`,
)
paid = await paymentOf(mh2Row.id)
check(
  'a card paid is recorded too',
  !r.error && paid?.method === 'card' && Number(paid.amount) === 33.5,
  { r, paid },
)
driverScreen = await driverView(DRIVER_MH)
check(
  '"my orders today": delivered count, cash and card totals',
  Number(driverScreen?.today?.delivered) === 2 &&
    Number(driverScreen.today.cash) === 50 &&
    Number(driverScreen.today.card) === 33.5,
  driverScreen?.today,
)

// Payments: staff of the branch read them; nobody writes them directly.
r = await as(
  'authenticated',
  OWNER,
  `select count(*)::int as n from public.order_payments where branch_id = 'al-mahamid'`,
)
check('owners read the payments', r.rows?.[0]?.n === 2, r)
r = await as(
  'authenticated',
  MANAGER_K14,
  `select count(*)::int as n from public.order_payments where branch_id = 'al-mahamid'`,
)
check(
  'a manager does not read another branch’s payments',
  r.rows?.[0]?.n === 0,
  r,
)
r = await as('anon', null, 'select count(*) from public.order_payments')
check('visitors read no payments', !!r.error, r)
for (const sql of [
  `insert into public.order_payments (order_number, branch_id, method, amount) values ('X', 'al-mahamid', 'cash', 1)`,
  `update public.order_payments set amount = 1 where true`,
  `delete from public.order_payments where true`,
]) {
  r = await as('authenticated', OWNER, sql)
  check(`nobody writes payments directly: ${sql.slice(0, 26)}…`, !!r.error, r)
}

// The day's summary and the driver's cash handed over to the branch.
const summaryAs = async (sub, day = null) =>
  as('authenticated', sub, 'select public.payments_summary($1) as r', [day])
r = await summaryAs(OWNER)
let mhDay = r.rows?.[0]?.r?.branches?.find((b) => b.branchId === 'al-mahamid')
check(
  'the day’s totals per branch by method, and the driver’s cash that waits',
  Number(mhDay?.cash?.count) === 1 &&
    Number(mhDay.cash.amount) === 50 &&
    Number(mhDay.card.amount) === 33.5 &&
    mhDay.drivers?.[0]?.driverId === DRIVER_MH &&
    Number(mhDay.drivers[0].waiting) === 50 &&
    Number(mhDay.drivers[0].cashOfDay) === 50,
  r,
)
r = await summaryAs(MANAGER_K14)
check(
  'a manager’s summary has only their branch',
  JSON.stringify(r.rows?.[0]?.r?.branches?.map((b) => b.branchId)) ===
    JSON.stringify(['kilo-14']),
  r,
)
const yesterday = (
  await db.query(
    `select ((now() at time zone 'Asia/Riyadh')::date - 1)::text as d`,
  )
).rows[0].d
r = await summaryAs(MANAGER_K14, yesterday)
check('a manager sees today only', r.error === 'not_allowed', r)
r = await summaryAs(OWNER, yesterday)
mhDay = r.rows?.[0]?.r?.branches?.find((b) => b.branchId === 'al-mahamid')
check(
  'an owner chooses the day',
  r.rows?.[0]?.r?.date === yesterday && Number(mhDay?.cash?.count) === 0,
  r,
)
r = await as(
  'authenticated',
  MANAGER_K14,
  `select public.hand_over_cash('al-mahamid', '${DRIVER_MH}')`,
)
check(
  'a manager cannot take another branch’s cash',
  r.error === 'not_allowed',
  r,
)
r = await as(
  'authenticated',
  OWNER,
  `select public.hand_over_cash('al-mahamid', '${DRIVER_MH}') as r`,
)
paid = await paymentOf(mh1Row.id)
check(
  '"handed over to the branch" marks the driver’s cash, with who and when',
  Number(r.rows?.[0]?.r?.count) === 1 &&
    Number(r.rows[0].r.amount) === 50 &&
    paid.handed_over_by === OWNER &&
    paid.handed_over_at !== null,
  { r, paid },
)
check(
  'card payments are never "handed over" by the driver',
  (await paymentOf(mh2Row.id)).handed_over_at === null,
)
r = await as(
  'authenticated',
  OWNER,
  `select public.hand_over_cash('al-mahamid', '${DRIVER_MH}')`,
)
check('nothing left to hand over', r.error === 'nothing_to_hand_over', r)
r = await summaryAs(OWNER)
mhDay = r.rows?.[0]?.r?.branches?.find((b) => b.branchId === 'al-mahamid')
check(
  'the summary then shows nothing waiting, and the hand-over in its history',
  Number(mhDay?.drivers?.[0]?.waiting) === 0 &&
    Number(mhDay.handovers?.[0]?.amount) === 50 &&
    mhDay.handovers[0].driverId === DRIVER_MH,
  mhDay,
)

// The branch marks a delivery delivered itself: the paid is recorded as the order says.
r = await as(
  'authenticated',
  MANAGER_K14,
  `select public.set_order_status('${k1Row.id}', 'preparing'),
     public.set_order_status('${k1Row.id}', 'out_for_delivery'),
     public.set_order_status('${k1Row.id}', 'delivered')`,
)
paid = await paymentOf(k1Row.id)
check(
  'a delivery marked delivered in the panel records its paid, at the branch',
  !r.error &&
    paid?.method === k1Row.payment &&
    Number(paid.amount) === Number(k1Row.total) &&
    paid.driver_id === null &&
    paid.recorded_by === MANAGER_K14 &&
    paid.handed_over_at !== null,
  { r, paid },
)

// The branches' drivers for the panel's warning.
r = await as('authenticated', OWNER, 'select public.list_branch_drivers() as r')
check('owners see every branch’s drivers', r.rows?.[0]?.r?.length === 2, r)
r = await as(
  'authenticated',
  MANAGER_K14,
  'select public.list_branch_drivers() as r',
)
check(
  'a manager sees their branch’s driver only',
  JSON.stringify(r.rows?.[0]?.r?.map((d) => d.userId)) ===
    JSON.stringify([DRIVER_K14]),
  r,
)
r = await as('authenticated', OWNER, 'select public.staff_names() as r')
check(
  'the driver’s name shows in the history of orders',
  r.rows?.[0]?.r?.[DRIVER_MH] === 'مندوب المحاميد',
  r,
)

// A driver who is off sees nothing and does nothing; new orders wait for a driver who is on.
const k2 = await placeFor('kilo-14')
const k2Row = await orderByNumber(k2.number)
r = await as(
  'authenticated',
  OWNER,
  `select public.set_staff_active('${DRIVER_K14}', false)`,
)
check('an owner turns a driver off', !r.error, r)
r = await asDriver(DRIVER_K14, 'select public.driver_orders()')
check('a driver who is off sees nothing', r.error === 'not_allowed', r)
r = await asDriver(DRIVER_K14, `select public.driver_pick_up('${k2Row.id}')`)
check('a driver who is off cannot pick up', r.error === 'not_allowed', r)
const k3 = await placeFor('kilo-14')
check(
  'while the branch has no driver who is on, a new order waits without one',
  (await orderByNumber(k3.number))?.driver_id === null,
)
r = await as(
  'authenticated',
  OWNER,
  `select public.set_staff_active('${DRIVER_K14}', true)`,
)
check(
  'turned on again, the driver gets the waiting order',
  !r.error && (await orderByNumber(k3.number))?.driver_id === DRIVER_K14,
  r,
)

// Tracking: only with the order's own token, and never anything personal.
const track = (number, token, role = 'anon') =>
  as(role, null, 'select public.track_order($1, $2) as r', [number, token])
for (const [name, number, token] of [
  ['no token', mh1.number, null],
  ['a wrong token', mh1.number, 'f'.repeat(64)],
  ['another order’s token', mh1.number, mh2.trackingToken],
  ['a token that is not one', mh1.number, `${mh1.trackingToken}' or '1'='1`],
  ['the token without the number', 'MH-0000', mh1.trackingToken],
]) {
  r = await track(number, token)
  check(`tracking refuses ${name}`, r.error === 'order_not_found', r)
}
r = await track(mh1.number, mh1.trackingToken)
const tracked = r.rows?.[0]?.r
check(
  'tracking with the right token gives the status, branch and times',
  tracked?.status === 'delivered' &&
    tracked.number === mh1.number &&
    tracked.branchId === 'al-mahamid' &&
    tracked.mode === 'delivery' &&
    JSON.stringify(tracked.steps.map((s) => s.status)) ===
      JSON.stringify([
        'new',
        'out_for_delivery',
        'delivery_failed',
        'preparing',
        'out_for_delivery',
        'delivered',
      ]),
  r,
)
check(
  'tracking shows no name, mobile, address, notes or items',
  JSON.stringify(Object.keys(tracked ?? {}).sort()) ===
    JSON.stringify([
      'branchId',
      'createdAt',
      'mode',
      'number',
      'status',
      'steps',
      'updatedAt',
    ]) &&
    !/زبون|9665|السلامة|maps|البوابة/.test(JSON.stringify(tracked)) &&
    tracked.steps.every(
      (s) => JSON.stringify(Object.keys(s).sort()) === '["at","status"]',
    ),
  tracked,
)
r = await as('anon', null, 'select public.place_order_checked($1)', [
  JSON.stringify(order()),
])
check('the inner order function cannot be called directly', !!r.error, r)
r = await as(
  'service_role',
  null,
  `select public.track_order('${mh1.number}', '${mh1.trackingToken}')`,
)
check('the sync key cannot track orders', !!r.error, r)

await db.exec(
  `update public.orders set created_at = now() - interval '13 months' where number = 'MH-1001'`,
)
r = await db.query('select public.delete_old_orders() as n')
check('orders older than 12 months are deleted', r.rows[0].n === 1)
r = await db.query(
  `select count(*)::int as n from public.order_items i where not exists (select 1 from public.orders o where o.id = i.order_id)`,
)
check('their items go with them', r.rows[0].n === 0)

console.log(failures === 0 ? 'ALL PASSED' : `${failures} FAILED`)
process.exit(failures === 0 ? 0 : 1)
