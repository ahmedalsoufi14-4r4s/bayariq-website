import { describe, expect, it } from 'vitest'
import {
  changeDue,
  driverWarning,
  failProblem,
  getDriverActions,
  isOpenForDriver,
  parseAmount,
  paymentProblem,
  sortDriverOrders,
} from './driverSteps.js'

describe('getDriverActions', () => {
  it('picks up an order that waits at the branch', () => {
    expect(getDriverActions('new')).toEqual(['pickUp'])
    expect(getDriverActions('preparing')).toEqual(['pickUp'])
  })

  it('delivers or gives back an order on its way', () => {
    expect(getDriverActions('out_for_delivery')).toEqual(['deliver', 'fail'])
  })

  it('has nothing for a finished order', () => {
    for (const status of ['delivered', 'delivery_failed', 'cancelled']) {
      expect(getDriverActions(status)).toEqual([])
      expect(isOpenForDriver(status)).toBe(false)
    }
  })
})

describe('sortDriverOrders', () => {
  it('puts the orders on the way first, then the waiting ones oldest first, then the finished newest first', () => {
    const orders = [
      {
        number: 'done-old',
        status: 'delivered',
        createdAt: '2026-12-13T08:00:00Z',
      },
      { number: 'new-late', status: 'new', createdAt: '2026-12-13T10:00:00Z' },
      {
        number: 'out',
        status: 'out_for_delivery',
        createdAt: '2026-12-13T11:00:00Z',
      },
      {
        number: 'new-early',
        status: 'preparing',
        createdAt: '2026-12-13T09:00:00Z',
      },
      {
        number: 'done-new',
        status: 'cancelled',
        createdAt: '2026-12-13T09:30:00Z',
      },
    ]
    expect(sortDriverOrders(orders).map((order) => order.number)).toEqual([
      'out',
      'new-early',
      'new-late',
      'done-new',
      'done-old',
    ])
  })
})

describe('parseAmount', () => {
  it('reads Western, Arabic and Persian digits with a point or a comma', () => {
    expect(parseAmount('120.5')).toBe(120.5)
    expect(parseAmount('١٢٠٫٥')).toBe(120.5)
    expect(parseAmount('۱۲۰,50')).toBe(120.5)
    expect(parseAmount(' 33 ')).toBe(33)
  })

  it('gives null for what is not an amount', () => {
    for (const text of ['', 'abc', '12a', '-5', '1.2.3', null]) {
      expect(parseAmount(text)).toBeNull()
    }
  })
})

describe('paymentProblem', () => {
  it('accepts cash or card with a positive amount in halalas', () => {
    expect(paymentProblem('cash', 50)).toBeNull()
    expect(paymentProblem('card', 33.5)).toBeNull()
  })

  it('refuses another method, and amounts the database would refuse', () => {
    expect(paymentProblem('bitcoin', 10)).toBe('invalid_payment')
    for (const amount of [0, -1, 10.005, 100001, null, Number.NaN]) {
      expect(paymentProblem('cash', amount)).toBe('invalid_amount')
    }
  })
})

describe('failProblem', () => {
  it('accepts the three reasons without words, and "other" with them', () => {
    expect(failProblem('no_answer', '')).toBeNull()
    expect(failProblem('wrong_address')).toBeNull()
    expect(failProblem('customer_cancelled', null)).toBeNull()
    expect(failProblem('other', 'المحل مغلق')).toBeNull()
  })

  it('asks for words for "other", and refuses an unknown reason', () => {
    expect(failProblem('other', '  ')).toBe('reason_required')
    expect(failProblem('other', 'x'.repeat(201))).toBe('reason_required')
    expect(failProblem('lost', 'x')).toBe('invalid_reason')
  })
})

describe('changeDue', () => {
  it('is the note minus the total', () => {
    expect(changeDue(500, 120)).toBe(380)
    expect(changeDue(100, 33.5)).toBe(66.5)
  })

  it('is null without change to give', () => {
    expect(changeDue(null, 120)).toBeNull()
    expect(changeDue(100, 100)).toBeNull()
  })
})

describe('driverWarning', () => {
  const drivers = [
    { userId: 'd1', name: 'مندوب المحاميد', active: true },
    { userId: 'd2', name: 'مندوب موقوف', active: false },
  ]
  const order = (changes) => ({
    mode: 'delivery',
    status: 'new',
    driverId: 'd1',
    ...changes,
  })

  it('says nothing while the order’s driver is on', () => {
    expect(driverWarning(order(), drivers)).toBeNull()
  })

  it('warns when no driver has the order, or its driver is off', () => {
    expect(driverWarning(order({ driverId: null }), drivers)).toBe('noDriver')
    expect(driverWarning(order({ driverId: 'd2' }), drivers)).toBe('driverOff')
    expect(driverWarning(order({ driverId: 'gone' }), drivers)).toBe(
      'driverOff',
    )
  })

  it('says nothing for a pickup, a finished order, or while the drivers are unknown', () => {
    expect(
      driverWarning(order({ mode: 'pickup', driverId: null }), drivers),
    ).toBeNull()
    expect(
      driverWarning(order({ status: 'delivered', driverId: null }), drivers),
    ).toBeNull()
    expect(driverWarning(order({ driverId: null }), null)).toBeNull()
  })
})
