// The product source "dataspace-api": the DataSpace ERP API, read-only. Not live yet: it is used
// only once data/product-source.json says { "source": "dataspace-api", "folder": "dataspace-api" }
// (docs/dataspace-api.md, after `npm run api-check` looks right).
//
// buildProducts() gives the same products as every source (see scripts/build-products.js), keyed
// by the POS code, so orders, the panel, offers, branch settings and every staff decision stay as
// they are. It always reads the real API (never a sample): the live site is never built from a
// made-up answer. SOURCE_DATE is the Saudi date of that read.
import { getSaudiToday } from '../../../src/lib/calendar.js'
import { MAPPING } from './mapping.js'
import { mapItems } from './mapItems.js'
import {
  readCurrentProducts,
  readFromApi,
  readPhotoIds,
  readSecrets,
} from './load.js'
import { toProducts } from './toProducts.js'

// Set by buildProducts(); build-products.js reads it after the products are built.
export let SOURCE_DATE = null

export async function buildProducts({ full = false } = {}) {
  const secrets = readSecrets()
  if (!secrets.baseUrl || !secrets.key) {
    throw new Error(
      'DATASPACE_API_BASE_URL or DATASPACE_API_KEY is empty in .env.secret (docs/dataspace-api.md)',
    )
  }
  const { records, mode } = await readFromApi({
    mapping: MAPPING,
    secrets,
    full: full || process.argv.includes('--full'),
  })
  const { items, diagnostics } = mapItems(records, MAPPING)
  const current = new Map(
    readCurrentProducts().map((product) => [
      product.posCode ?? product.id,
      product,
    ]),
  )
  const products = toProducts(items, {
    current,
    photoIds: readPhotoIds(),
    mapping: MAPPING,
  })
  SOURCE_DATE = getSaudiToday()
  console.log(
    `DataSpace API: ${records.length} records, ${products.length} products shown (${mode.reason}); ${Object.keys(diagnostics.unknownBranches).length} unknown branch codes.`,
  )
  return products
}
