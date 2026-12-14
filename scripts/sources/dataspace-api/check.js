// npm run api-check: a dry run of the DataSpace API. It reads the API (or a saved sample answer),
// maps it with mapping.js, compares it with the site's products of today and writes the report to
// .dataspace/api-check-report.md. It changes nothing: not public/data/, not Supabase, not the
// live source. (Reading the API keeps its records in .dataspace/ for the next "changed since".)
//
//   npm run api-check                     the API; without a key, the files in .dataspace/samples/
//   npm run api-check -- --sample a.json  this saved answer (more than one --sample: pages)
//   npm run api-check -- --full           a full read even when "changed since" would do
import { MAPPING } from './mapping.js'
import { mapItems } from './mapItems.js'
import {
  readCurrentProducts,
  readFromApi,
  readFromSamples,
  readSecrets,
  sampleFiles,
  writeReport,
} from './load.js'
import { buildReport, reportMarkdown } from './report.js'

const args = process.argv.slice(2)
const samplePaths = args.flatMap((arg, index) =>
  arg === '--sample' && args[index + 1] ? [args[index + 1]] : [],
)
const full = args.includes('--full')

async function readRecords() {
  if (samplePaths.length > 0) return readFromSamples(samplePaths, MAPPING)
  const secrets = readSecrets()
  if (secrets.baseUrl && secrets.key) {
    return readFromApi({ mapping: MAPPING, secrets, full })
  }
  const saved = sampleFiles()
  if (saved.length > 0) {
    console.log(
      'No API key in .env.secret yet: using the sample answers in .dataspace/samples/.',
    )
    return readFromSamples(saved, MAPPING)
  }
  throw new Error(
    'Nothing to read: put the API address and key in .env.secret, or a sample answer in .dataspace/samples/ (docs/dataspace-api.md).',
  )
}

try {
  const { records, source, mode } = await readRecords()
  const { items, diagnostics } = mapItems(records, MAPPING)
  const now = new Date()
  const report = buildReport({
    items,
    diagnostics,
    current: readCurrentProducts(),
    mapping: MAPPING,
    now,
  })
  const path = writeReport(
    reportMarkdown(report, {
      source,
      mode: mode.reason,
      at: now.toISOString(),
    }),
  )
  const { counts, vat } = report
  console.log(
    [
      `Read ${records.length} records from ${source} (${mode.reason}).`,
      `Items ${counts.apiItems} · matched ${counts.matched} · new ${counts.added} · missing ${counts.missing}`,
      `Price differences ${report.priceDifferences.length} · negative quantities ${report.negativeQuantities.length} · cartons ${report.cartons.length}`,
      `VAT: ${vat.asGiven} match as given, ${vat.plusVat} with 15% added → ${vat.verdict} (mapping.js: ${vat.setting})`,
      `Fields missing: ${Object.keys(diagnostics.missingFields).join(', ') || 'none'} · cost fields dropped: ${diagnostics.droppedFields.length}`,
      `Report: ${path}`,
      'Nothing was changed in the site or in Supabase.',
    ].join('\n'),
  )
} catch (error) {
  // The client's messages never carry the key.
  console.error(`api-check stopped: ${error.message}`)
  process.exitCode = 1
}
