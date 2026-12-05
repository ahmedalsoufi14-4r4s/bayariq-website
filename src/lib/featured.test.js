import { describe, expect, it } from 'vitest'
import {
  chooseFeatured,
  featuredCategories,
  featuredFromSettings,
} from './featured.js'

const milk = { id: 'milk', category: 'dairy' }
const laban = { id: 'laban', category: 'dairy' }
const oil = { id: 'oil', category: 'oils' }
const carton = { id: 'carton', category: 'oils', pickupOnly: true }
const defaults = [{ id: 'default-1' }, { id: 'default-2' }]
const ids = (list) => list.map((product) => product.id)

describe('featuredCategories', () => {
  it('lists each category once, in the order of the list', () => {
    expect(
      featuredCategories([
        { id: 'a', category: 'oils' },
        { id: 'b', category: 'dairy' },
        { id: 'c', category: 'oils' },
      ]),
    ).toEqual(['oils', 'dairy'])
    expect(featuredCategories([])).toEqual([])
  })
})

describe('chooseFeatured', () => {
  const byCategory = { dairy: [milk, laban], oils: [oil, carton] }

  it('uses the default list when the staff chose none', () => {
    expect(chooseFeatured(defaults, [], byCategory)).toBe(defaults)
  })

  it('uses the staff’s list, in their order, once every category has loaded', () => {
    const custom = [
      { id: 'oil', category: 'oils' },
      { id: 'milk', category: 'dairy' },
    ]
    expect(ids(chooseFeatured(defaults, custom, byCategory))).toEqual([
      'oil',
      'milk',
    ])
  })

  it('keeps the default list until every category it needs has loaded', () => {
    const custom = [
      { id: 'milk', category: 'dairy' },
      { id: 'oil', category: 'oils' },
    ]
    expect(chooseFeatured(defaults, custom, { dairy: [milk] })).toBe(defaults)
  })

  it('skips a code that left the files and a pickup-only product', () => {
    const custom = [
      { id: 'gone', category: 'dairy' },
      { id: 'carton', category: 'oils' },
      { id: 'laban', category: 'dairy' },
    ]
    expect(ids(chooseFeatured(defaults, custom, byCategory))).toEqual(['laban'])
  })

  it('falls back to the default list when nothing usable is left', () => {
    const custom = [{ id: 'carton', category: 'oils' }]
    expect(chooseFeatured(defaults, custom, byCategory)).toBe(defaults)
  })
})

describe('featuredFromSettings', () => {
  it('reads the lists of get_public_settings', () => {
    expect(
      featuredFromSettings({
        featured: { 'kilo-14': [{ id: 'milk', category: 'dairy' }] },
      }),
    ).toEqual({ 'kilo-14': [{ id: 'milk', category: 'dairy' }] })
  })

  it('leaves out a code with no category and anything not a list', () => {
    expect(
      featuredFromSettings({
        featured: {
          'kilo-14': [
            { id: 'milk', category: 'dairy' },
            { id: 'gone', category: null },
            'x',
          ],
          'al-mahamid': 'oops',
        },
      }),
    ).toEqual({
      'kilo-14': [{ id: 'milk', category: 'dairy' }],
      'al-mahamid': [],
    })
  })

  it('gives nothing when there is no answer or it is not an object', () => {
    expect(featuredFromSettings(null)).toEqual({})
    expect(featuredFromSettings({})).toEqual({})
    expect(featuredFromSettings({ featured: [] })).toEqual({})
    expect(featuredFromSettings({ featured: 'x' })).toEqual({})
  })
})
