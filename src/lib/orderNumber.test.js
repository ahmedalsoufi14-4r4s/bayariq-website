import { describe, expect, it } from 'vitest'
import { formatOrderNumber, isOrderNumber } from './orderNumber.js'

describe('order numbers', () => {
  it('join the branch code and the running number', () => {
    expect(formatOrderNumber('MH', 1024)).toBe('MH-1024')
    expect(formatOrderNumber('K14', 1001)).toBe('K14-1001')
  })

  it('are recognised, and other text is not', () => {
    expect(isOrderNumber('HZ-1001')).toBe(true)
    expect(isOrderNumber('mh-1001')).toBe(false)
    expect(isOrderNumber('MH-12')).toBe(false)
    expect(isOrderNumber('MH 1001')).toBe(false)
  })
})
