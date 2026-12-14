// Reading the API's records (or a saved sample answer), and the site's products of today. The
// only part of this folder that touches files and the network; the logic is in the pure files.
//
// On this computer, git-ignored (it may hold prices and stock, and never a cost field):
//   .dataspace/samples/*.json   sample answers of the API, to test before having a key
//   .dataspace/snapshot.json    the records of the last successful read (for "changed since")
//   .dataspace/state.json       { lastSuccessAt, lastFullAt }
//   .dataspace/api-check-report.md   the report of `npm run api-check`
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs'
import { basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createApiClient } from './client.js'
import { chooseMode, mergeChanged, nextState } from './incremental.js'
import { dropCostFields, readField, recordKey } from './mapItems.js'

export function projectFile(path) {
  return new URL(`../../../${path}`, import.meta.url)
}

export const LOCAL_DIR = '.dataspace'
const SAMPLES_DIR = `${LOCAL_DIR}/samples`
const SNAPSHOT_FILE = `${LOCAL_DIR}/snapshot.json`
const STATE_FILE = `${LOCAL_DIR}/state.json`

const readJson = (path) => JSON.parse(readFileSync(projectFile(path), 'utf8'))

function writeLocal(path, data) {
  mkdirSync(projectFile(`${LOCAL_DIR}/`), { recursive: true })
  writeFileSync(projectFile(path), data)
}

// The API's address and key, from the environment (later a GitHub secret) or .env.secret. They
// are only handed to the client: never printed.
export function readSecrets() {
  if (existsSync(projectFile('.env.secret'))) {
    process.loadEnvFile(projectFile('.env.secret'))
  }
  return {
    baseUrl: (process.env.DATASPACE_API_BASE_URL ?? '').trim(),
    key: (process.env.DATASPACE_API_KEY ?? '').trim(),
  }
}

// The sample answers saved in .dataspace/samples/ (each file one answer, or one page of it).
export function sampleFiles() {
  if (!existsSync(projectFile(`${SAMPLES_DIR}/`))) return []
  return readdirSync(projectFile(`${SAMPLES_DIR}/`))
    .filter((name) => name.endsWith('.json'))
    .sort()
    .map((name) => fileURLToPath(projectFile(`${SAMPLES_DIR}/${name}`)))
}

// The records of a saved answer: the list at mapping.api.items.itemsAt, or the file itself when
// it is a list.
export function readSample(path, mapping) {
  const answer = JSON.parse(readFileSync(path, 'utf8'))
  if (Array.isArray(answer)) return answer
  const list = readField(answer, mapping.api.items.itemsAt)
  if (!Array.isArray(list)) {
    throw new Error(
      `${basename(path)} has no list at "${mapping.api.items.itemsAt}" (mapping.js, itemsAt)`,
    )
  }
  return list
}

// The products of the site today, from public/data/products/*.json.
export function readCurrentProducts() {
  const folder = projectFile('public/data/products/')
  if (!existsSync(folder)) return []
  return readdirSync(folder)
    .filter((name) => name.endsWith('.json'))
    .flatMap((name) => readJson(`public/data/products/${name}`))
}

// The ids of the products with a photo.
export function readPhotoIds() {
  const credits = readJson('public/data/photo-credits.json')
  return new Set(credits.map((credit) => credit.productId))
}

// The records from the API: everything, or only what changed since the last successful read when
// the API can do that (incremental.js). Their cost fields are removed before they are kept.
// Gives { records, source, mode }.
export async function readFromApi({ mapping, secrets, full = false }) {
  const client = createApiClient({ ...mapping.api, ...secrets })
  const endpoint = mapping.api.items
  const state = existsSync(projectFile(STATE_FILE))
    ? readJson(STATE_FILE)
    : null
  const hasSnapshot = existsSync(projectFile(SNAPSHOT_FILE))
  const mode = chooseMode({
    full,
    changedSince: endpoint.changedSince,
    state,
    hasSnapshot,
  })
  const clean = (list) => list.map((record) => dropCostFields(record, mapping))

  let records
  if (mode.mode === 'changed') {
    const changed = clean(
      await client.getAll(endpoint, {
        [endpoint.changedSince.param]: mode.since,
      }),
    )
    records = mergeChanged(readJson(SNAPSHOT_FILE), changed, (record) =>
      recordKey(record, mapping),
    )
    mode.reason += ` (${changed.length} records changed)`
  } else {
    records = clean(await client.getAll(endpoint))
  }
  // Saved only after a read that worked, so a failed read never leaves half a list.
  writeLocal(SNAPSHOT_FILE, JSON.stringify(records))
  writeLocal(
    STATE_FILE,
    `${JSON.stringify(nextState(state, mode.mode), null, 2)}\n`,
  )
  return { records, source: 'the API', mode }
}

export function readFromSamples(paths, mapping) {
  return {
    records: paths.flatMap((path) => readSample(path, mapping)),
    source: `sample ${paths.map((path) => basename(path)).join(', ')}`,
    mode: { mode: 'sample', reason: 'a saved answer, not the API' },
  }
}

export function writeReport(markdown) {
  const path = `${LOCAL_DIR}/api-check-report.md`
  writeLocal(path, markdown)
  return fileURLToPath(projectFile(path))
}
