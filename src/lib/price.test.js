import { describe, expect, it } from 'vitest'
import { formatPrice, formatProductPrice } from './price.js'

describe('formatPrice', () => {
  it('shows whole prices without decimals', () => {
    expect(formatPrice(5, 'ر.س')).toBe('5 ر.س')
  })

  it('shows other prices with two decimals', () => {
    expect(formatPrice(4.5, 'SAR')).toBe('4.50 SAR')
  })
})

describe('formatProductPrice', () => {
  const t = {
    currency: 'ر.س',
    products: {
      perKg: 'للكيلو',
      priceFrom: 'من {price}',
      priceOnRequest: 'السعر عند الطلب',
    },
  }

  it('gives the price, per kilo for products sold by weight', () => {
    expect(formatProductPrice({ price: 16.5, unit: 'piece' }, t)).toBe(
      '16.50 ر.س',
    )
    expect(formatProductPrice({ price: 25, unit: 'kg' }, t)).toBe(
      '25 ر.س للكيلو',
    )
  })

  it('says "from" when the branches charge different prices', () => {
    expect(
      formatProductPrice({ price: 69, unit: 'piece', priceVaries: true }, t),
    ).toBe('من 69 ر.س')
  })

  it('says "price on request" without a price', () => {
    expect(formatProductPrice({ price: null, unit: 'piece' }, t)).toBe(
      'السعر عند الطلب',
    )
  })
})
