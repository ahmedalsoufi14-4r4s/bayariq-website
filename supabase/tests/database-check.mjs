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

const project = fileURLToPath(new URL('../..', import.meta.url))
const db = new PGlite()

await db.exec(`
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema auth;
  create table auth.users (id uuid primary key, email text);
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
r = await as(
  'authenticated',
  MANAGER_K14,
  `insert into public.offers (title_ar, starts_on, ends_on, branch_ids) values ('عرض', current_date, current_date, array['al-mahamid'])`,
)
check('manager cannot add an offer for another branch', r.error, r)
r = await as(
  'authenticated',
  MANAGER_K14,
  `insert into public.offers (title_ar, starts_on, ends_on, branch_ids) values ('عرض', current_date - 1, current_date + 5, array['kilo-14'])`,
)
check('manager adds an offer for their branch', !r.error, r)
r = await as(
  'authenticated',
  OWNER,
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
