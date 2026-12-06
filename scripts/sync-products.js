// Uploads the site's product data to Supabase, so the database prices orders (place_order) with
// exactly the products and branch prices the site shows. It reads the files `npm run products`
// wrote in public/data/ (the same files the site is built from) and never anything else.
//
//   npm run sync-products              upload. Needs the secret key (SUPABASE_SECRET_KEY) in the
//                                      git-ignored file .env.secret, or as a GitHub secret.
//   npm run sync-products -- --check   only compare with the database (the public key is enough)
//
// After an upload it writes data/product-sync.json (source, version, hash). Commit that file: the
// build stops when public/data/ no longer matches it (vite.config.js), so the site can never show
// other products or prices than the database charges.
// The key is only ever sent to Supabase; this script never prints it.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import {
  hashProducts,
  readSiteProducts,
  shortVersion,
  toSyncRows,
} from './lib/productData.js'

// Rows per request: small enough for the API, few enough requests (about 19 for 19 000 products).
const BATCH_SIZE = 1000

function projectFile(path) {
  return new URL(`../${path}`, import.meta.url)
}

function readJson(path) {
  return JSON.parse(readFileSync(projectFile(path), 'utf8'))
}

// The URL and keys: from the environment (GitHub Actions), else from .env.local and .env.secret.
for (const file of ['.env.local', '.env.secret']) {
  if (existsSync(projectFile(file))) process.loadEnvFile(projectFile(file))
}
const url = (process.env.VITE_SUPABASE_URL ?? '').replace(/\/+$/, '')
const publicKey = process.env.VITE_SUPABASE_ANON_KEY ?? ''
const secretKey = process.env.SUPABASE_SECRET_KEY ?? ''
const checkOnly = process.argv.includes('--check')

function stop(message) {
  console.error(message)
  process.exit(1)
}

// Calls the database's REST API. Error texts come from Supabase and never contain the key.
async function post(path, body, key) {
  const response = await fetch(`${url}/rest/v1/${path}`, {
    method: 'POST',
    headers: {
      apikey: key,
      'Content-Type': 'application/json',
      // Inserting rows: no need to send them all back. (Functions always answer.)
      ...(!path.startsWith('rpc/') && { Prefer: 'return=minimal' }),
    },
    body: JSON.stringify(body),
  })
  const text = await response.text()
  if (!response.ok) {
    throw new Error(`${path}: ${response.status} ${text.slice(0, 300)}`)
  }
  return text ? JSON.parse(text) : null
}

if (!url) stop('VITE_SUPABASE_URL is missing (see docs/admin-setup.md).')

const { source } = readJson('data/product-source.json')
const catalog = readJson('public/data/catalog.json')
const products = readSiteProducts(readJson)
const dataHash = hashProducts(products)
const version = shortVersion(dataHash)
if (catalog.dataHash !== dataHash || catalog.source !== source) {
  stop('public/data/ is not what `npm run products` wrote. Run it first.')
}

if (checkOnly) {
  if (!publicKey) stop('VITE_SUPABASE_ANON_KEY is missing.')
  let settings
  try {
    settings = await post('rpc/get_public_settings', {}, publicKey)
  } catch (error) {
    // The database is not set up yet (or not reachable): nothing to compare with.
    console.warn(`Could not read the database, not compared: ${error.message}`)
    process.exit(0)
  }
  const synced = settings?.productSync
  if (!synced) {
    console.warn(
      'The database has no product data yet: run npm run sync-products.',
    )
    process.exit(0)
  }
  if (synced.dataHash !== dataHash) {
    stop(
      `The database holds ${synced.source} ${synced.version}, the site ${source} ${version}. Run npm run sync-products.`,
    )
  }
  console.log(`The database holds the site's products: ${source} ${version}.`)
  process.exit(0)
}

if (!secretKey) {
  stop(
    'SUPABASE_SECRET_KEY is missing. Paste it after "SUPABASE_SECRET_KEY=" in the file .env.secret (see docs/admin-setup.md).',
  )
}

const rows = toSyncRows(products)
console.log(
  `Uploading ${rows.length} products (${source}, version ${version})…`,
)
const syncId = await post(
  'rpc/start_product_sync',
  {
    p_source: source,
    p_version: version,
    p_data_hash: dataHash,
    p_product_count: rows.length,
  },
  secretKey,
)
for (let start = 0; start < rows.length; start += BATCH_SIZE) {
  const batch = rows.slice(start, start + BATCH_SIZE).map((row) => ({
    sync_id: syncId,
    pos_code: row.posCode,
    name: row.name,
    category: row.category,
    unit: row.unit,
    pickup_only: row.pickupOnly,
    needs_review: row.needsReview,
    pickup_from_count: row.pickupFromCount,
    prices: row.prices,
  }))
  await post('product_import_rows', batch, secretKey)
  console.log(`  ${Math.min(start + BATCH_SIZE, rows.length)} / ${rows.length}`)
}
const result = await post(
  'rpc/finish_product_sync',
  { p_sync_id: syncId },
  secretKey,
)

writeFileSync(
  projectFile('data/product-sync.json'),
  `${JSON.stringify(
    {
      source,
      version,
      dataHash,
      productCount: result.products,
      priceCount: result.prices,
      syncedAt: new Date().toISOString(),
    },
    null,
    2,
  )}\n`,
)
console.log(
  `Done: ${result.products} products, ${result.prices} branch prices. Commit data/product-sync.json.`,
)
if (result.orphanOverrides > 0) {
  console.log(
    `${result.orphanOverrides} panel decisions are about POS codes that are no longer in the data: see "Products" in the panel.`,
  )
}
