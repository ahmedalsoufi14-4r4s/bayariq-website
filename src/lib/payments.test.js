import { describe, expect, it } from 'vitest'
import { cashWaiting, summarizePayments, totalOfDay } from './payments.js'

// 13 Dec 2026, 10:00 in Riyadh (UTC+3), and 00:30 on the 14th there (still the 13th in UTC).
const TODAY = '2026-12-13T07:00:00Z'
const LATE = '2026-12-13T21:30:00Z'
const drivers = [
  {
    userId: 'd1',
    name: 'مندوب المحاميد',
    branchId: 'al-mahamid',
    deletedAt: null,
  },
  { userId: 'd2', name: 'مندوب سابق', branchId: 'al-mahamid', deletedAt: 'x' },
]
const payments = [
  {
    branchId: 'al-mahamid',
    method: 'cash',
    amount: 50,
    driverId: 'd1',
    recordedAt: TODAY,
    handedOverAt: null,
  },
  {
    branchId: 'al-mahamid',
    method: 'cash',
    amount: 20.25,
    driverId: 'd1',
    recordedAt: TODAY,
    handedOverAt: TODAY,
    handedOverBy: 'm1',
  },
  {
    branchId: 'al-mahamid',
    method: 'card',
    amount: 33.5,
    driverId: 'd1',
    recordedAt: TODAY,
    handedOverAt: null,
  },
  {
    branchId: 'al-mahamid',
    method: 'cash',
    amount: 10,
    driverId: 'd1',
    recordedAt: LATE,
    handedOverAt: null,
  },
  {
    branchId: 'kilo-14',
    method: 'cash',
    amount: 99,
    driverId: null,
    recordedAt: TODAY,
    handedOverAt: TODAY,
  },
]

describe('summarizePayments', () => {
  const summary = summarizePayments({
    payments,
    drivers,
    branchIds: ['al-mahamid', 'kilo-14'],
    date: '2026-12-13',
    names: { m1: 'المدير' },
  })
  const mahamid = summary.branches[0]

  it('adds up each method of the Saudi day', () => {
    expect(mahamid.cash).toEqual({ count: 2, amount: 70.25 })
    expect(mahamid.card).toEqual({ count: 1, amount: 33.5 })
    expect(summary.branches[1].cash).toEqual({ count: 1, amount: 99 })
  })

  it('gives each driver their cash of the day and what still waits, whatever the day', () => {
    expect(mahamid.drivers).toEqual([
      {
        driverId: 'd1',
        name: 'مندوب المحاميد',
        cashOfDay: 70.25,
        waiting: 60,
        waitingCount: 2,
      },
    ])
  })

  it('lists the hand-overs of the day with who took the cash', () => {
    expect(mahamid.handovers).toEqual([
      { driverId: 'd1', count: 1, amount: 20.25, by: 'المدير', at: TODAY },
    ])
    // Payments the branch recorded itself (no driver) are not hand-overs.
    expect(summary.branches[1].handovers).toEqual([])
  })

  it('totals every branch for the card at the top', () => {
    expect(totalOfDay(summary)).toEqual({
      cash: 169.25,
      card: 33.5,
      count: 4,
      cashCount: 3,
      cardCount: 1,
    })
    expect(totalOfDay(null)).toEqual({
      cash: 0,
      card: 0,
      count: 0,
      cashCount: 0,
      cardCount: 0,
    })
  })

  it('lists the drivers whose cash has not reached the branch yet', () => {
    expect(cashWaiting(summary)).toEqual([
      { branchId: 'al-mahamid', driver: mahamid.drivers[0] },
    ])
    expect(cashWaiting(null)).toEqual([])
  })
})
