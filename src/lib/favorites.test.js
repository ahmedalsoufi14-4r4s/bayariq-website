import { describe, expect, it } from 'vitest'
import { getFavoriteProducts, isFavorite, toggleFavorite } from './favorites.js'

const milk = {
  id: '1',
  name: 'حليب',
  category: 'dairy',
  price: 6,
  unit: 'piece',
}
const rice = {
  id: '2',
  name: 'رز',
  category: 'tea-coffee',
  price: 30,
  unit: 'piece',
  image: 'images/products/2.webp',
  searchText: 'رز',
}

describe('toggleFavorite', () => {
  it('adds a product at the front, as a copy of what the page needs', () => {
    const once = toggleFavorite([milk], rice)
    expect(once.map((product) => product.id)).toEqual(['2', '1'])
    expect(once[0]).toEqual({
      id: '2',
      name: 'رز',
      category: 'tea-coffee',
      price: 30,
      unit: 'piece',
      image: 'images/products/2.webp',
    })
  })

  it('takes it out again, without changing the old list', () => {
    const list = [milk, rice]
    expect(toggleFavorite(list, milk)).toEqual([rice])
    expect(list).toEqual([milk, rice])
  })
})

describe('isFavorite', () => {
  it('says whether a product is in the list', () => {
    expect(isFavorite([milk], '1')).toBe(true)
    expect(isFavorite([milk], '2')).toBe(false)
  })
})

describe('getFavoriteProducts', () => {
  it("shows today's product once its category has loaded, and leaves out products that are gone", () => {
    const todaysMilk = { ...milk, price: 7 }
    const gone = { ...milk, id: 'gone' }
    expect(
      getFavoriteProducts([milk, gone, rice], { dairy: [todaysMilk] }),
    ).toEqual([todaysMilk, rice])
  })
})
