// "Only what changed since the last time", ready for when the API offers it
// (mapping.api.items.changedSince). Pure: incremental.test.js.
//
// The full list of records from the last successful read is kept on this computer
// (.dataspace/snapshot.json, git-ignored, cost fields already removed), with the time of that
// read (.dataspace/state.json: { lastSuccessAt, lastFullAt }). A "changed" read asks only for the
// records changed since lastSuccessAt (minus a few minutes, in case the clocks differ) and puts
// them into that list. A change read cannot see items that were deleted, so a full read is done
// anyway every FULL_EVERY_DAYS days, and whenever something is missing.

export const FULL_EVERY_DAYS = 7
export const OVERLAP_MS = 5 * 60 * 1000
const DAY_MS = 24 * 60 * 60 * 1000

// { mode: 'full' | 'changed', since (ISO, for 'changed'), reason }.
export function chooseMode({
  full = false,
  changedSince,
  state,
  hasSnapshot,
  now = new Date(),
}) {
  if (full) return { mode: 'full', reason: 'asked for a full read (--full)' }
  if (!changedSince) {
    return {
      mode: 'full',
      reason: 'the API has no "changed since" (mapping.js)',
    }
  }
  if (!state?.lastSuccessAt || !hasSnapshot) {
    return { mode: 'full', reason: 'no earlier full read on this computer' }
  }
  const lastFull = Date.parse(state.lastFullAt ?? '')
  if (!Number.isFinite(lastFull) || now - lastFull > FULL_EVERY_DAYS * DAY_MS) {
    return {
      mode: 'full',
      reason: `the last full read is older than ${FULL_EVERY_DAYS} days`,
    }
  }
  const since = new Date(Date.parse(state.lastSuccessAt) - OVERLAP_MS)
  return {
    mode: 'changed',
    since: since.toISOString(),
    reason: `only what changed since ${state.lastSuccessAt}`,
  }
}

// The saved records with the changed ones put in: a changed record replaces the one with the
// same key (keyOf: recordKey in mapItems.js), a new one is added.
export function mergeChanged(snapshot, changed, keyOf) {
  const byKey = new Map(snapshot.map((record) => [keyOf(record), record]))
  for (const record of changed) byKey.set(keyOf(record), record)
  return [...byKey.values()]
}

// The state after a successful read.
export function nextState(state, mode, now = new Date()) {
  const at = now.toISOString()
  return {
    lastSuccessAt: at,
    lastFullAt: mode === 'full' ? at : (state?.lastFullAt ?? null),
  }
}
