import { describe, expect, it } from 'vitest'
import {
  buildHash,
  categoryHash,
  matchRoute,
  offerHash,
  parseHash,
  productHash,
  searchHash,
} from './routes.js'

describe('parseHash', () => {
  it('reads the path and the query', () => {
    expect(parseHash('#/search?q=milk')).toEqual({
      path: '/search',
      query: { q: 'milk' },
    })
  })

  it('treats an empty hash as the home page', () => {
    expect(parseHash('')).toEqual({ path: '/', query: {} })
    expect(parseHash('#')).toEqual({ path: '/', query: {} })
  })

  it('decodes Arabic text in the query', () => {
    expect(parseHash(searchHash('حليب')).query.q).toBe('حليب')
  })
})

describe('matchRoute', () => {
  it('finds the page and the values of its parts', () => {
    expect(matchRoute('/')).toEqual({ name: 'home', params: {} })
    expect(matchRoute('/category/dairy')).toEqual({
      name: 'category',
      params: { id: 'dairy' },
    })
    expect(matchRoute('/product/1030757')).toEqual({
      name: 'product',
      params: { id: '1030757' },
    })
    expect(matchRoute('/cart').name).toBe('cart')
    expect(matchRoute('/privacy').name).toBe('privacy')
    expect(matchRoute('/orders').name).toBe('myOrders')
  })

  it('finds an offer by its id, and the address offerHash builds', () => {
    expect(matchRoute('/offer/summer')).toEqual({
      name: 'offer',
      params: { id: 'summer' },
    })
    const id = '3f2b8c1e-5d4a-4b6f-9a7e-0c1d2e3f4a5b'
    expect(offerHash({ id })).toBe(`#/offer/${id}`)
    expect(matchRoute(offerHash({ id }).slice(1)).params.id).toBe(id)
    expect(matchRoute('/offer').name).toBe('notFound')
  })

  it('ignores a slash at the end', () => {
    expect(matchRoute('/cart/').name).toBe('cart')
  })

  it('gives notFound for unknown and broken addresses', () => {
    expect(matchRoute('/nothing-here').name).toBe('notFound')
    expect(matchRoute('/category').name).toBe('notFound')
    expect(matchRoute('/category/dairy/extra').name).toBe('notFound')
    expect(matchRoute('/category/%E0%A4%A').name).toBe('notFound')
  })
})

describe('buildHash', () => {
  it('leaves out empty values', () => {
    expect(buildHash('/category/dairy', { sort: '', brand: null })).toBe(
      '#/category/dairy',
    )
    expect(buildHash('/search', { q: 'milk' })).toBe('#/search?q=milk')
  })

  it('makes the addresses of categories, searches and products', () => {
    expect(categoryHash('tea-coffee')).toBe('#/category/tea-coffee')
    expect(searchHash('  milk ')).toBe('#/search?q=milk')
    expect(productHash({ id: '1030757', category: 'dairy' })).toBe(
      '#/product/1030757?category=dairy',
    )
  })

  it('gives back what parseHash and matchRoute read', () => {
    const { path, query } = parseHash(
      categoryHash('dairy', { sort: 'price-low' }),
    )
    expect(matchRoute(path).params.id).toBe('dairy')
    expect(query.sort).toBe('price-low')
  })
})
