import { describe, expect, it } from 'vitest'
import { readRefusal } from './rest.js'

describe('readRefusal', () => {
  it('reads the code and detail of a database refusal', () => {
    expect(
      readRefusal({
        code: 'P0001',
        message: 'item_not_available',
        details: '1030757',
      }),
    ).toEqual({ code: 'item_not_available', detail: '1030757' })
  })

  it('calls anything else unknown, so no raw error text reaches a customer', () => {
    expect(
      readRefusal({ message: 'permission denied for table orders' }),
    ).toEqual({ code: 'unknown', detail: null })
    expect(readRefusal(null)).toEqual({ code: 'unknown', detail: null })
  })
})
