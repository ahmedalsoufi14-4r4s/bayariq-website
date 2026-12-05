import { describe, expect, it } from 'vitest'
import { hasCartonWord, isPickupOnly } from './pickupOnly.js'

const NO_CHANGES = { add: [], remove: [] }
const product = (posName, unit = 'piece', extra = {}) => ({
  id: '1080021',
  posName,
  unit,
  ...extra,
})

describe('hasCartonWord', () => {
  it('finds كرتون, كرتونة and كرتونه as words, not "كرتوني" (packed in a carton)', () => {
    expect(hasCartonWord('اندومي دجاج كرتون صغير 40*70 جم')).toBe(true)
    expect(hasCartonWord('مياه نوفا كرتونة 40 * 330 مل')).toBe(true)
    expect(hasCartonWord('مياه نوفا (كرتونه)')).toBe(true)
    expect(hasCartonWord('لبن الطائف مخيض كرتوني 500 مل')).toBe(false)
    expect(hasCartonWord('مياه نوفا 330 مل')).toBe(false)
  })
})

describe('isPickupOnly', () => {
  it('marks the POS units كرتون, شدة and بالة', () => {
    expect(
      isPickupOnly(product('حليب السعودية 20 + 4', 'carton'), NO_CHANGES),
    ).toBe(true)
    expect(isPickupOnly(product('مياه 12 * 600 مل', 'pack'), NO_CHANGES)).toBe(
      true,
    )
    expect(isPickupOnly(product('مناديل', 'bale'), NO_CHANGES)).toBe(true)
    expect(isPickupOnly(product('مياه 330 مل', 'piece'), NO_CHANGES)).toBe(
      false,
    )
    expect(isPickupOnly(product('ارز 5 كيلو', 'bag'), NO_CHANGES)).toBe(false)
  })

  it('marks a name that says كرتون, whatever its unit', () => {
    expect(
      isPickupOnly(product('اندومي كرتون صغير 40*70 جم'), NO_CHANGES),
    ).toBe(true)
  })

  it('does not mark a leading count of 12 or more by itself: such prices are per piece', () => {
    expect(isPickupOnly(product('بيبسي علب 24 * 320 مل'), NO_CHANGES)).toBe(
      false,
    )
  })

  it('marks a count of 12 or more kept because the price is for the whole carton', () => {
    expect(
      isPickupOnly(
        product('لوزين كب كيك فانيلا 18 * 30 جم', 'piece', {
          wholeCarton: true,
        }),
        NO_CHANGES,
      ),
    ).toBe(true)
  })

  it('lets data/pickup-only.json add and remove products by POS code, over the rules', () => {
    const changes = { add: ['0001'], remove: ['1080021'] }
    expect(isPickupOnly(product('اندومي كرتون', 'carton'), changes)).toBe(false)
    expect(
      isPickupOnly(product('مياه 330 مل', 'piece', { id: '0001' }), changes),
    ).toBe(true)
    // A reused POS code: the second product is "0001-2", with posCode "0001".
    expect(
      isPickupOnly(
        product('مياه 330 مل', 'piece', { id: '0001-2', posCode: '0001' }),
        changes,
      ),
    ).toBe(true)
  })
})
