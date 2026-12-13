import { describe, expect, it } from 'vitest'
import { MY_ORDERS_LIMIT, addMyOrder, recentOrders } from './myOrders.js'

const NOW = new Date('2026-12-13T12:00:00Z')
const TOKEN = 'a'.repeat(64)

const order = (number, placedAt = '2026-12-13T10:00:00Z', changes = {}) => ({
  number,
  token: TOKEN,
  branchId: 'al-mahamid',
  mode: 'delivery',
  total: 66,
  placedAt,
  ...changes,
})

describe('recentOrders', () => {
  it('keeps well-formed orders, newest first', () => {
    const list = [
      order('MH-1001', '2026-12-10T10:00:00Z'),
      order('MH-1002', '2026-12-12T10:00:00Z'),
    ]
    expect(recentOrders(list, NOW).map((item) => item.number)).toEqual([
      'MH-1002',
      'MH-1001',
    ])
  })

  it('drops orders older than 30 days', () => {
    const list = [
      order('MH-1001', '2026-11-12T11:00:00Z'),
      order('MH-1002', '2026-11-14T12:00:00Z'),
    ]
    expect(recentOrders(list, NOW).map((item) => item.number)).toEqual([
      'MH-1002',
    ])
  })

  it('drops broken entries and keeps nothing personal', () => {
    const list = [
      null,
      'MH-1001',
      order('not a number'),
      order('MH-1003', '2026-12-13T09:00:00Z', { token: 'short' }),
      order('MH-1004', 'yesterday'),
      order('MH-1005', '2026-12-13T09:00:00Z', {
        name: 'أحمد',
        phone: '966550000000',
        total: 'lots',
        mode: 'drone',
      }),
    ]
    expect(recentOrders(list, NOW)).toEqual([
      {
        number: 'MH-1005',
        token: TOKEN,
        branchId: 'al-mahamid',
        mode: 'delivery',
        total: null,
        placedAt: '2026-12-13T09:00:00Z',
      },
    ])
    expect(recentOrders('nonsense', NOW)).toEqual([])
    expect(recentOrders(null, NOW)).toEqual([])
  })
})

describe('addMyOrder', () => {
  it('puts the new order first and replaces one with the same number', () => {
    const list = [order('MH-1001', '2026-12-12T10:00:00Z')]
    const next = addMyOrder(
      list,
      order('MH-1002', '2026-12-13T11:00:00Z', { mode: 'pickup' }),
      NOW,
    )
    expect(next.map((item) => [item.number, item.mode])).toEqual([
      ['MH-1002', 'pickup'],
      ['MH-1001', 'delivery'],
    ])
    const again = addMyOrder(
      next,
      order('MH-1002', '2026-12-13T11:00:00Z', { total: 70 }),
      NOW,
    )
    expect(again).toHaveLength(2)
    expect(again[0].total).toBe(70)
  })

  it('keeps the last 20 orders', () => {
    let list = []
    for (let index = 0; index < 25; index += 1) {
      const minute = String(index).padStart(2, '0')
      list = addMyOrder(
        list,
        order(`MH-${1000 + index}`, `2026-12-13T10:${minute}:00Z`),
        NOW,
      )
    }
    expect(list).toHaveLength(MY_ORDERS_LIMIT)
    expect(list[0].number).toBe('MH-1024')
    expect(list.at(-1).number).toBe('MH-1005')
  })
})
