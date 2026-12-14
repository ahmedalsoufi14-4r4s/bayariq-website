import { describe, expect, it } from 'vitest'
import { chooseMode, mergeChanged, nextState } from './incremental.js'

const NOW = new Date('2027-01-15T10:00:00.000Z')
const changedSince = { param: 'updated_since' }
const state = {
  lastSuccessAt: '2027-01-15T02:00:00.000Z',
  lastFullAt: '2027-01-12T02:00:00.000Z',
}

describe('chooseMode', () => {
  it('reads only what changed when everything is ready, a few minutes back', () => {
    expect(
      chooseMode({ changedSince, state, hasSnapshot: true, now: NOW }),
    ).toEqual({
      mode: 'changed',
      since: '2027-01-15T01:55:00.000Z',
      reason: 'only what changed since 2027-01-15T02:00:00.000Z',
    })
  })

  it('falls back to a full read', () => {
    const full = (options) =>
      chooseMode({
        changedSince,
        state,
        hasSnapshot: true,
        now: NOW,
        ...options,
      }).mode
    expect(full({ full: true })).toBe('full')
    expect(full({ changedSince: null })).toBe('full')
    expect(full({ state: null })).toBe('full')
    expect(full({ hasSnapshot: false })).toBe('full')
    // Deleted items only show in a full read: one at least every 7 days.
    expect(
      full({ state: { ...state, lastFullAt: '2027-01-07T02:00:00.000Z' } }),
    ).toBe('full')
  })
})

describe('mergeChanged', () => {
  it('replaces changed records and adds new ones', () => {
    const keyOf = (record) => record.code
    expect(
      mergeChanged(
        [
          { code: '1', price: 1 },
          { code: '2', price: 2 },
        ],
        [
          { code: '2', price: 2.5 },
          { code: '3', price: 3 },
        ],
        keyOf,
      ),
    ).toEqual([
      { code: '1', price: 1 },
      { code: '2', price: 2.5 },
      { code: '3', price: 3 },
    ])
  })
})

describe('nextState', () => {
  it('moves the full-read time only after a full read', () => {
    expect(nextState(state, 'changed', NOW)).toEqual({
      lastSuccessAt: NOW.toISOString(),
      lastFullAt: state.lastFullAt,
    })
    expect(nextState(null, 'full', NOW)).toEqual({
      lastSuccessAt: NOW.toISOString(),
      lastFullAt: NOW.toISOString(),
    })
  })
})
