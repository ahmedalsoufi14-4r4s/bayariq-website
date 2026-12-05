import { describe, expect, it } from 'vitest'
import store from '../data/store.json'
import {
  findNearestDeliveringBranch,
  formatDistance,
  formatFees,
  getDeliveryFee,
  getDistanceKm,
  getFreeDeliveryProgress,
  getLocationUrl,
  getMaxKm,
  getMissingAmount,
  getZone,
  isFreeDelivery,
  reachesMinimum,
} from './delivery.js'

// The same rules as the store's today, written here so the tests keep their meaning: 5 SAR up to
// 3 km (about 5 to 10 minutes), 10 SAR up to 5 km (about 15 minutes), nothing further, from
// 20 SAR, free from 200 SAR.
const delivery = {
  zones: [
    {
      maxKm: 3,
      fee: 5,
      time_ar: '5 إلى 10 دقائق تقريبًا',
      time_en: 'about 5 to 10 minutes',
    },
    {
      maxKm: 5,
      fee: 10,
      time_ar: '15 دقيقة تقريبًا',
      time_en: 'about 15 minutes',
    },
  ],
  minimumOrder: 20,
  freeFrom: 200,
}

// One degree of latitude is about 111.2 km, so this is `km` north of a place.
function north(place, km) {
  return {
    latitude: place.latitude + km / 111.195,
    longitude: place.longitude,
  }
}

const shop = { latitude: 21.45, longitude: 39.39 }

describe('getDistanceKm', () => {
  it('is 0 for the same place', () => {
    expect(getDistanceKm(shop, shop)).toBe(0)
  })

  it('measures in a straight line, in both directions', () => {
    expect(getDistanceKm(shop, north(shop, 4))).toBeCloseTo(4, 2)
    expect(getDistanceKm(north(shop, 4), shop)).toBeCloseTo(4, 2)
  })

  it('knows how far apart Jeddah and Makkah are', () => {
    const jeddah = { latitude: 21.5433, longitude: 39.1728 }
    const makkah = { latitude: 21.4225, longitude: 39.8262 }
    const distance = getDistanceKm(jeddah, makkah)
    expect(distance).toBeGreaterThan(68)
    expect(distance).toBeLessThan(70)
  })
})

describe('getZone', () => {
  it.each([
    [0, 5],
    [2.9, 5],
    [3, 5],
    [3.01, 10],
    [5, 10],
  ])('%s km costs %s SAR', (distanceKm, fee) => {
    expect(getZone(distanceKm, delivery).fee).toBe(fee)
  })

  it('is null outside the delivery area', () => {
    expect(getZone(5.01, delivery)).toBe(null)
    expect(getMaxKm(delivery)).toBe(5)
  })
})

describe('minimum order and free delivery', () => {
  it('delivers from 20 SAR', () => {
    expect(reachesMinimum(19.99, delivery)).toBe(false)
    expect(reachesMinimum(20, delivery)).toBe(true)
  })

  it('is free from 200 SAR', () => {
    expect(isFreeDelivery(199.99, delivery)).toBe(false)
    expect(isFreeDelivery(200, delivery)).toBe(true)
  })

  it('says how much is missing, without floating point leftovers', () => {
    expect(getMissingAmount(49.9, 50)).toBe(0.1)
    expect(getMissingAmount(120, 200)).toBe(80)
    expect(getMissingAmount(250, 200)).toBe(0)
  })
})

describe('getDeliveryFee', () => {
  it('follows the zone', () => {
    expect(getDeliveryFee({ total: 60, distanceKm: 2, delivery })).toBe(5)
    expect(getDeliveryFee({ total: 60, distanceKm: 4, delivery })).toBe(10)
  })

  it('is 0 for an order with free delivery', () => {
    expect(getDeliveryFee({ total: 200, distanceKm: 4, delivery })).toBe(0)
  })

  it('without a location is only known when delivery is free', () => {
    expect(getDeliveryFee({ total: 60, distanceKm: null, delivery })).toBe(null)
    expect(getDeliveryFee({ total: 200, distanceKm: null, delivery })).toBe(0)
  })

  it('does not exist too far away, even for a big order', () => {
    expect(getDeliveryFee({ total: 500, distanceKm: 6, delivery })).toBe(null)
  })
})

describe('findNearestDeliveringBranch', () => {
  const near = { id: 'near', ...north(shop, 1), delivers: true }
  const far = { id: 'far', ...north(shop, 4), delivers: true }
  const pickupOnly = { id: 'pickup-only', ...shop, delivers: false }

  it('picks the nearest branch that delivers', () => {
    expect(
      findNearestDeliveringBranch(shop, [far, pickupOnly, near], delivery),
    ).toBe(near)
  })

  it('is null when every branch is too far', () => {
    const place = north(shop, 30)
    expect(findNearestDeliveringBranch(place, [near, far], delivery)).toBe(null)
  })

  it('uses the zones of each branch when it has its own', () => {
    // A customer at the shop is 4 km from `far`: inside the store's 5 km, but this branch now
    // delivers only to 2 km.
    const narrow = {
      ...far,
      delivery: { ...delivery, zones: [{ maxKm: 2, fee: 5 }] },
    }
    expect(findNearestDeliveringBranch(shop, [narrow], delivery)).toBe(null)
    expect(findNearestDeliveringBranch(shop, [far], delivery)).toBe(far)
  })
})

describe('formatFees and formatDistance', () => {
  it('names the possible fees in each language', () => {
    expect(formatFees(delivery, 'ar', 'ر.س')).toBe('5 أو 10 ر.س')
    expect(formatFees(delivery, 'en', 'SAR')).toBe('5 or 10 SAR')
  })

  it('rounds a distance to one decimal, with Western digits', () => {
    expect(formatDistance(2.1234, 'ar')).toBe('2.1')
    expect(formatDistance(4, 'en')).toBe('4')
  })
})

describe('getLocationUrl', () => {
  it('is a Google Maps link with the coordinates', () => {
    expect(
      getLocationUrl({ latitude: 21.4452077, longitude: 39.3938651 }),
    ).toBe('https://www.google.com/maps?q=21.445208,39.393865')
  })
})

describe('the rules in store.json', () => {
  it('are the ones the family confirmed', () => {
    expect(store.delivery).toMatchObject(delivery)
  })

  it('deliver from three branches: Al Harazat is pickup only for now', () => {
    expect(
      store.branches
        .filter((branch) => branch.delivers)
        .map((branch) => branch.id),
    ).toEqual(['al-mahamid', 'kilo-14', 'al-hamdaniyah'])
    expect(
      store.branches.find((branch) => branch.id === 'al-harazat').delivers,
    ).toBe(false)
  })

  it('every branch has coordinates to measure from', () => {
    for (const branch of store.branches) {
      expect(branch.latitude).toBeTypeOf('number')
      expect(branch.longitude).toBeTypeOf('number')
    }
  })
})

describe('getFreeDeliveryProgress', () => {
  it('says what is missing and how much of the way the order is', () => {
    expect(getFreeDeliveryProgress(50, delivery)).toEqual({
      missing: 150,
      ratio: 0.25,
      isFree: false,
    })
  })

  it('is full and free from the free-delivery amount', () => {
    expect(getFreeDeliveryProgress(200, delivery)).toEqual({
      missing: 0,
      ratio: 1,
      isFree: true,
    })
    expect(getFreeDeliveryProgress(350.5, delivery).ratio).toBe(1)
  })

  it('starts empty for an empty cart', () => {
    expect(getFreeDeliveryProgress(0, delivery)).toEqual({
      missing: 200,
      ratio: 0,
      isFree: false,
    })
  })
})
