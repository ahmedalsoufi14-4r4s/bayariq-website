import { describe, expect, it } from 'vitest'
import { getPlaceholderArt } from './placeholderArt.js'

describe('getPlaceholderArt', () => {
  it('draws what the name says the product is', () => {
    expect(getPlaceholderArt('رز ابو كاس مزة بسمتي 5 كيلو')).toBe('sack')
    expect(getPlaceholderArt('ارز العائلة بسمتي 5 كجم')).toBe('sack')
    expect(getPlaceholderArt('سكر بني خيرات 1 كجم')).toBe('sack')
    expect(getPlaceholderArt('شاي ربيع 24 * 25 خيط')).toBe('mug')
    expect(getPlaceholderArt('حليب المراعي طازج 2.85 لتر')).toBe('milk')
    expect(getPlaceholderArt('زيت عافية 1.5 لتر')).toBe('drop')
  })

  it('looks at the first two words before the first one', () => {
    expect(getPlaceholderArt('حليب اطفال نان 400 جم')).toBe('baby-bottle')
    expect(getPlaceholderArt('ايس كريم فانيلا')).toBe('snowflake')
  })

  it('ignores letter variants', () => {
    expect(getPlaceholderArt('قهوه عربية')).toBe('mug')
    expect(getPlaceholderArt('أرز')).toBe('sack')
  })

  it('gives a plain box when the name does not say, never a drawing of something else', () => {
    expect(getPlaceholderArt('المراعي كريمة حامضة 200 جم')).toBe('box')
    expect(getPlaceholderArt('ويفر بالكريمة')).toBe('box')
    expect(getPlaceholderArt('طقم مصفي استيل 3 حبة')).toBe('box')
  })
})
