import { describe, expect, it } from 'vitest'
import {
  OFFER_IMAGE,
  coverCrop,
  imageFolder,
  isOfferImagePath,
  makeImagePath,
  targetSize,
} from './offerImage.js'

describe('coverCrop', () => {
  it('cuts the sides of a wide picture', () => {
    // 2000 x 750 is wider than 16:9, so the height stays and the width shrinks to 1333.
    expect(coverCrop(2000, 750)).toEqual({ sx: 334, sy: 0, sw: 1333, sh: 750 })
  })

  it('cuts the top and bottom of a tall picture (a phone held upright)', () => {
    // 3000 x 4000: the width stays, the height becomes 1688.
    expect(coverCrop(3000, 4000)).toEqual({
      sx: 0,
      sy: 1156,
      sw: 3000,
      sh: 1688,
    })
  })

  it('keeps a picture that already has the shape', () => {
    expect(coverCrop(1600, 900)).toEqual({ sx: 0, sy: 0, sw: 1600, sh: 900 })
  })

  it('always stays inside the picture', () => {
    for (const [width, height] of [
      [1, 1],
      [10, 3],
      [3, 10],
      [4032, 3024],
    ]) {
      const { sx, sy, sw, sh } = coverCrop(width, height)
      expect(sx).toBeGreaterThanOrEqual(0)
      expect(sy).toBeGreaterThanOrEqual(0)
      expect(sx + sw).toBeLessThanOrEqual(width)
      expect(sy + sh).toBeLessThanOrEqual(height)
    }
  })
})

describe('targetSize', () => {
  it('shrinks a big picture to 1280 x 720', () => {
    expect(targetSize(4000)).toEqual({ width: 1280, height: 720 })
  })

  it('never stretches a small one', () => {
    expect(targetSize(640)).toEqual({ width: 640, height: 360 })
  })

  it('stays well under what the storage accepts', () => {
    expect(OFFER_IMAGE.maxUploadBytes).toBe(2 * 1024 * 1024)
  })
})

describe('picture paths', () => {
  const id = '6f0c2d3a-1b4e-4c5d-8e9f-0a1b2c3d4e5f'

  it('puts a manager’s pictures in their branch folder and an owner’s in "all"', () => {
    expect(imageFolder({ role: 'manager', branchId: 'kilo-14' })).toBe(
      'kilo-14',
    )
    expect(imageFolder({ role: 'owner', branchId: null })).toBe('all')
  })

  it('makes a path the database accepts', () => {
    expect(isOfferImagePath(makeImagePath('kilo-14', id, 'webp'))).toBe(true)
    expect(isOfferImagePath(makeImagePath('all', id, 'jpg'))).toBe(true)
  })

  it('refuses anything else', () => {
    for (const bad of [
      null,
      undefined,
      '',
      'cat.webp',
      `${id}.webp`,
      `kilo-14/${id}.png`,
      `kilo-14/../all/${id}.webp`,
      `KILO/${id}.webp`,
      `a/b/${id}.webp`,
      `kilo-14/${id}.webp?x=1`,
      `https://x.com/${id}.webp`,
    ]) {
      expect(isOfferImagePath(bad)).toBe(false)
    }
  })
})
