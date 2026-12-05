import { describe, expect, it } from 'vitest'
import {
  applyOrderChange,
  localPhone,
  matchesFilters,
  sortNewestFirst,
  startOfNextDay,
} from './orderFilters.js'

// Times in this computer's time zone, as the date fields mean them.
function at(day, hour) {
  return new Date(2026, 11, day, hour).toISOString()
}

const order = {
  id: 'a',
  branchId: 'al-mahamid',
  status: 'new',
  createdAt: at(5, 10),
}

describe('matchesFilters', () => {
  it('shows the open orders of every branch by default', () => {
    expect(matchesFilters(order, {})).toBe(true)
    for (const status of [
      'preparing',
      'out_for_delivery',
      'ready_for_pickup',
    ]) {
      expect(matchesFilters({ ...order, status }, {})).toBe(true)
    }
    for (const status of ['delivered', 'picked_up', 'cancelled']) {
      expect(matchesFilters({ ...order, status }, {})).toBe(false)
    }
  })

  it('filters by branch, by one status or none', () => {
    expect(matchesFilters(order, { branchId: 'kilo-14' })).toBe(false)
    expect(matchesFilters(order, { branchId: 'al-mahamid' })).toBe(true)
    const done = { ...order, status: 'delivered' }
    expect(matchesFilters(done, { status: 'all' })).toBe(true)
    expect(matchesFilters(done, { status: 'delivered' })).toBe(true)
    expect(matchesFilters(order, { status: 'delivered' })).toBe(false)
  })

  it('takes in both days of a date range, whole', () => {
    const range = { from: '2026-12-05', to: '2026-12-05' }
    expect(matchesFilters({ ...order, createdAt: at(5, 0) }, range)).toBe(true)
    expect(matchesFilters({ ...order, createdAt: at(5, 23) }, range)).toBe(true)
    expect(matchesFilters({ ...order, createdAt: at(4, 23) }, range)).toBe(
      false,
    )
    expect(matchesFilters({ ...order, createdAt: at(6, 0) }, range)).toBe(false)
    expect(matchesFilters(order, { from: '2026-12-06' })).toBe(false)
    expect(matchesFilters(order, { to: '2026-12-04' })).toBe(false)
  })

  it('counts the next day from midnight, also across a month', () => {
    expect(startOfNextDay('2026-11-30')).toEqual(new Date(2026, 11, 1))
  })
})

describe('applyOrderChange', () => {
  const older = { ...order, id: 'old', createdAt: at(4, 9) }

  it('puts a new order first', () => {
    expect(applyOrderChange([older], order, {}).map((item) => item.id)).toEqual(
      ['a', 'old'],
    )
  })

  it('replaces an order that changed, in its place, never twice', () => {
    const preparing = { ...older, status: 'preparing' }
    expect(applyOrderChange([order, older], preparing, {})).toEqual([
      order,
      preparing,
    ])
  })

  it('takes out an order that no longer matches the filters', () => {
    const delivered = { ...order, status: 'delivered' }
    expect(applyOrderChange([order, older], delivered, {})).toEqual([older])
  })

  it('does not add an order of another branch', () => {
    const other = { ...order, id: 'b', branchId: 'kilo-14' }
    expect(
      applyOrderChange([order], other, { branchId: 'al-mahamid' }),
    ).toEqual([order])
  })
})

describe('sortNewestFirst and localPhone', () => {
  it('sorts the newest first without changing the list it was given', () => {
    const list = [{ createdAt: at(3, 1) }, { createdAt: at(5, 1) }]
    expect(sortNewestFirst(list)[0].createdAt).toBe(at(5, 1))
    expect(list[0].createdAt).toBe(at(3, 1))
  })

  it('writes a saved mobile number the Saudi way', () => {
    expect(localPhone('966551234567')).toBe('0551234567')
    expect(localPhone('12345')).toBe('12345')
  })
})
