import { describe, expect, it } from 'vitest'
import { forBranch, getBranchPrice, getBranchesWith } from './branchProducts.js'

const almarai = {
  id: '1030757',
  name: 'حليب المراعي طازج 2.85 لتر',
  prices: { 'kilo-14': 16.5, 'al-hamdaniyah': 16.5, 'al-harazat': 16.5 },
}
const nido = {
  id: '1030021',
  name: 'حليب نيدو بودرة 1800 جم',
  prices: {
    'al-mahamid': 69,
    'kilo-14': 69,
    'al-hamdaniyah': 69,
    'al-harazat': 72,
  },
}

describe('getBranchPrice', () => {
  it("gives the branch's own price, or null when it does not sell the product", () => {
    expect(getBranchPrice(nido, 'kilo-14')).toBe(69)
    expect(getBranchPrice(nido, 'al-harazat')).toBe(72)
    expect(getBranchPrice(almarai, 'al-mahamid')).toBe(null)
  })
})

describe('forBranch', () => {
  it("keeps only what the branch sells, at the branch's price", () => {
    expect(forBranch([almarai, nido], 'al-mahamid')).toEqual([
      { ...nido, price: 69 },
    ])
    expect(
      forBranch([almarai, nido], 'al-harazat').map((p) => p.price),
    ).toEqual([16.5, 72])
  })

  it('without a branch, shows every product from its lowest price', () => {
    expect(forBranch([almarai, nido], null)).toEqual([
      { ...almarai, price: 16.5, priceVaries: false },
      { ...nido, price: 69, priceVaries: true },
    ])
  })
})

describe('getBranchesWith', () => {
  it('lists the branches that sell the product, with their prices', () => {
    const branches = [
      { id: 'al-mahamid' },
      { id: 'kilo-14' },
      { id: 'al-hamdaniyah' },
      { id: 'al-harazat' },
    ]
    expect(getBranchesWith(almarai, branches)).toEqual([
      { branch: { id: 'kilo-14' }, price: 16.5 },
      { branch: { id: 'al-hamdaniyah' }, price: 16.5 },
      { branch: { id: 'al-harazat' }, price: 16.5 },
    ])
  })
})
