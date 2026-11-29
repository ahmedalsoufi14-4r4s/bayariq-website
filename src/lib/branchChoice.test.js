import { describe, expect, it } from 'vitest'
import {
  getBranchesFor,
  getDeliveryAlternative,
  readChoice,
  sortByDistance,
  suggestBranch,
} from './branchChoice.js'

const delivery = {
  zones: [
    { maxKm: 3, fee: 5 },
    { maxKm: 5, fee: 10 },
  ],
  minimumOrder: 50,
  freeFrom: 200,
}

// Three branches about 4.4 km apart along the same latitude (0.04° of longitude near Jeddah).
const branches = [
  { id: 'west', delivers: true, latitude: 21.5, longitude: 39.1 },
  { id: 'middle', delivers: false, latitude: 21.5, longitude: 39.14 },
  { id: 'east', delivers: true, latitude: 21.5, longitude: 39.18 },
]

describe('getBranchesFor', () => {
  it('offers every branch for pickup and only delivering ones for delivery', () => {
    expect(getBranchesFor('pickup', branches)).toHaveLength(3)
    expect(
      getBranchesFor('delivery', branches).map((branch) => branch.id),
    ).toEqual(['west', 'east'])
  })
})

describe('readChoice', () => {
  it('keeps a choice that fits the store', () => {
    expect(
      readChoice({ method: 'pickup', branchId: 'middle' }, branches),
    ).toEqual({ method: 'pickup', branchId: 'middle' })
  })

  it('drops a delivery from a branch that does not deliver', () => {
    expect(
      readChoice({ method: 'delivery', branchId: 'middle' }, branches),
    ).toBeNull()
  })

  it('drops unknown branches, unknown methods and broken values', () => {
    expect(
      readChoice({ method: 'pickup', branchId: 'gone' }, branches),
    ).toBeNull()
    expect(
      readChoice({ method: 'drone', branchId: 'west' }, branches),
    ).toBeNull()
    expect(readChoice(null, branches)).toBeNull()
    expect(readChoice('west', branches)).toBeNull()
  })

  it('leaves out anything else that was saved', () => {
    expect(
      readChoice({ method: 'pickup', branchId: 'west', extra: 1 }, branches),
    ).toEqual({ method: 'pickup', branchId: 'west' })
  })
})

describe('sortByDistance', () => {
  it('puts the nearest branch first, with its distance', () => {
    const sorted = sortByDistance(
      { latitude: 21.5, longitude: 39.17 },
      branches,
    )
    expect(sorted.map(({ branch }) => branch.id)).toEqual([
      'east',
      'middle',
      'west',
    ])
    expect(sorted[0].distanceKm).toBeCloseTo(1.04, 1)
  })
})

describe('suggestBranch', () => {
  // Next to the middle branch, which does not deliver: east is 3.6 km away, west 4.7 km.
  const nearMiddle = { latitude: 21.5, longitude: 39.145 }

  it('suggests the nearest branch for pickup, even one that does not deliver', () => {
    expect(
      suggestBranch({ method: 'pickup', place: nearMiddle, branches, delivery })
        .id,
    ).toBe('middle')
  })

  it('suggests the nearest branch that delivers that far for delivery', () => {
    expect(
      suggestBranch({
        method: 'delivery',
        place: nearMiddle,
        branches,
        delivery,
      }).id,
    ).toBe('east')
  })

  it('suggests nothing for delivery when every branch is too far', () => {
    expect(
      suggestBranch({
        method: 'delivery',
        place: { latitude: 21.9, longitude: 39.1 },
        branches,
        delivery,
      }),
    ).toBeNull()
  })
})

describe('getDeliveryAlternative', () => {
  const [west, middle, east] = branches

  it('without a location, offers the delivering branch nearest to the chosen one', () => {
    const nearWest = {
      ...west,
      id: 'near-west',
      delivers: false,
      longitude: 39.11,
    }
    expect(
      getDeliveryAlternative({
        branch: nearWest,
        place: null,
        branches: [...branches, nearWest],
        delivery,
      }),
    ).toBe(west)
  })

  it('with a location, offers the nearest branch that delivers that far', () => {
    const nearEast = { latitude: 21.5, longitude: 39.17 }
    expect(
      getDeliveryAlternative({
        branch: middle,
        place: nearEast,
        branches,
        delivery,
      }),
    ).toBe(east)
  })

  it('offers none when no branch delivers that far', () => {
    const farAway = { latitude: 22.5, longitude: 39.14 }
    expect(
      getDeliveryAlternative({
        branch: middle,
        place: farAway,
        branches,
        delivery,
      }),
    ).toBe(null)
  })
})
