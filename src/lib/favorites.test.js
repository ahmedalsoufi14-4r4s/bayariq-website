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
      getFavoriteProducts([milk, gone, rice], { dairy: [todaysMilk] }).products,
    ).toEqual([todaysMilk, rice])
  })

  it('shows the price of the chosen branch, and sets apart what it does not sell', () => {
    const milkInTwo = { ...milk, prices: { 'kilo-14': 7, 'al-harazat': 7.5 } }
    const riceInOne = { ...rice, prices: { 'kilo-14': 30 } }
    const loaded = { dairy: [milkInTwo], 'tea-coffee': [riceInOne] }
    const inHarazat = getFavoriteProducts([milk, rice], loaded, 'al-harazat')
    expect(inHarazat.products).toEqual([{ ...milkInTwo, price: 7.5 }])
    expect(inHarazat.unavailable.map((product) => product.id)).toEqual(['2'])
  })
})
