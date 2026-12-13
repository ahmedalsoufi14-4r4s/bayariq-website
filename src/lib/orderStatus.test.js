import { describe, expect, it } from 'vitest'
import {
  ORDER_STATUSES,
  canMoveTo,
  getNextStatuses,
  isFinalStatus,
} from './orderStatus.js'

describe('getNextStatuses', () => {
  it('moves a new order to preparing, or cancels it', () => {
    expect(getNextStatuses('new', 'delivery')).toEqual([
      'preparing',
      'cancelled',
    ])
  })

  it('sends a delivery out, and gets a pickup ready', () => {
    expect(getNextStatuses('preparing', 'delivery')[0]).toBe('out_for_delivery')
    expect(getNextStatuses('preparing', 'pickup')[0]).toBe('ready_for_pickup')
  })

  it('ends a delivery as delivered and a pickup as picked up', () => {
    expect(getNextStatuses('out_for_delivery', 'delivery')[0]).toBe('delivered')
    expect(getNextStatuses('ready_for_pickup', 'pickup')[0]).toBe('picked_up')
  })

  it('sends a failed delivery back to preparing, or cancels it', () => {
    expect(getNextStatuses('delivery_failed', 'delivery')).toEqual([
      'preparing',
      'cancelled',
    ])
  })

  it('has no step after the last one', () => {
    for (const status of ['delivered', 'picked_up', 'cancelled']) {
      expect(isFinalStatus(status)).toBe(true)
      expect(getNextStatuses(status, 'delivery')).toEqual([])
    }
  })

  it('knows nothing of an unknown status', () => {
    expect(getNextStatuses('lost', 'pickup')).toEqual([])
  })
})

describe('canMoveTo', () => {
  it('never skips a step', () => {
    expect(canMoveTo('new', 'delivered', 'delivery')).toBe(false)
    expect(canMoveTo('preparing', 'out_for_delivery', 'pickup')).toBe(false)
  })

  it('cancels from every step before the last', () => {
    const open = ORDER_STATUSES.filter((status) => !isFinalStatus(status))
    for (const status of open) {
      expect(canMoveTo(status, 'cancelled', 'delivery')).toBe(true)
    }
  })
})
