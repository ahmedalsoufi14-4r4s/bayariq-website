import { describe, expect, it } from 'vitest'
import store from '../data/store.json'
import ar from '../i18n/ar.json'
import en from '../i18n/en.json'
import {
  getBranchLabel,
  getCallUrl,
  getMapEmbedUrl,
  getSendHintKey,
  takesWhatsAppOrders,
  withActiveBranches,
} from './branches.js'

const ready = { id: 'ready', whatsapp: '966500000000' }
const notReady = { id: 'not-ready', whatsapp: 'NEEDS-AHMED' }

describe('withActiveBranches', () => {
  it('keeps only the branches that are turned on, and the rest of the store', () => {
    const on = { id: 'on', active: true }
    const off = { id: 'off', active: false }
    expect(withActiveBranches({ name: 'Store', branches: [on, off] })).toEqual({
      name: 'Store',
      branches: [on],
    })
  })
})

describe('the branches on the site', () => {
  it('are the four active ones, each with its own WhatsApp number', () => {
    // vite.config.js leaves hidden branches ("active": false) out of this import, like on the site.
    expect(store.branches.map(({ id, whatsapp }) => [id, whatsapp])).toEqual([
      ['al-mahamid', '966535320640'],
      ['kilo-14', '966535327437'],
      ['al-hamdaniyah', '966535325463'],
      ['al-harazat', '966536642990'],
    ])
  })

  it('include Al Harazat: open 24 hours, pickup only, its photo still coming', () => {
    const harazat = store.branches.find((branch) => branch.id === 'al-harazat')
    expect(harazat).toMatchObject({
      active: true,
      delivers: false,
      name_ar: 'أسواق بيارق التوفيق التجارية',
      photo: 'NEEDS-AHMED',
    })
    expect(harazat.hours).toEqual([
      expect.objectContaining({ time_ar: '24 ساعة', time_en: '24 hours' }),
    ])
  })

  it('have the same WhatsApp number as their phone', () => {
    for (const branch of store.branches) {
      expect(branch.phone.replace(/\D/g, '')).toBe(branch.whatsapp)
    }
  })
})

describe('getBranchLabel', () => {
  function label(id, language) {
    const t = language === 'ar' ? ar : en
    const branch = store.branches.find((item) => item.id === id)
    return getBranchLabel({
      branch,
      store,
      template: t.contact.branch,
      language,
    })
  }

  it('is the district for a branch of the store itself', () => {
    expect(label('al-mahamid', 'ar')).toBe('فرع المحاميد')
    expect(label('kilo-14', 'en')).toBe('Kilo 14 branch')
  })

  it('puts the name on its sign in front for a branch with another name', () => {
    expect(label('al-harazat', 'ar')).toBe(
      'أسواق بيارق التوفيق التجارية - فرع الحرازات',
    )
    expect(label('al-harazat', 'en')).toBe(
      'Aswaq Bayariq Al Tawfiq - Al Harazat branch',
    )
  })
})

describe('getCallUrl', () => {
  it('takes the spaces out of the number', () => {
    expect(getCallUrl('+966 53 532 0640')).toBe('tel:+966535320640')
  })
})

describe('getMapEmbedUrl', () => {
  it('is a Google map of the coordinates, in the language of the site', () => {
    expect(getMapEmbedUrl({ latitude: 21.5, longitude: 39.2 }, 'ar')).toBe(
      'https://www.google.com/maps?q=21.5,39.2&z=16&hl=ar&output=embed',
    )
  })
})

describe('takesWhatsAppOrders', () => {
  it('is true only for a branch with a real WhatsApp number', () => {
    expect(takesWhatsAppOrders(ready)).toBe(true)
    expect(takesWhatsAppOrders(notReady)).toBe(false)
    expect(takesWhatsAppOrders(undefined)).toBe(false)
  })
})

describe('getSendHintKey', () => {
  it('says WhatsApp orders are coming soon while no branch has a number', () => {
    expect(
      getSendHintKey({
        branches: [notReady],
        branch: notReady,
        hasOrder: true,
      }),
    ).toBe('whatsappComingSoon')
  })

  it('asks for something to order before anything else', () => {
    expect(
      getSendHintKey({
        branches: [ready, notReady],
        branch: ready,
        hasOrder: false,
      }),
    ).toBe('emptyHint')
  })

  it('asks the customer to choose a branch', () => {
    expect(
      getSendHintKey({
        branches: [ready, notReady],
        branch: undefined,
        hasOrder: true,
      }),
    ).toBe('chooseBranch')
  })

  it('says when the chosen branch does not take WhatsApp orders yet', () => {
    expect(
      getSendHintKey({
        branches: [ready, notReady],
        branch: notReady,
        hasOrder: true,
      }),
    ).toBe('branchWhatsappComingSoon')
  })

  it('says when a delivery order is below the minimum, before the distance', () => {
    expect(
      getSendHintKey({
        branches: [ready],
        branch: ready,
        hasOrder: true,
        isBelowMinimum: true,
        isOutsideArea: true,
      }),
    ).toBe('belowMinimumHint')
  })

  it('says when delivery is asked for from a branch that only offers pickup', () => {
    expect(
      getSendHintKey({
        branches: [ready],
        branch: ready,
        hasOrder: true,
        isPickupOnly: true,
        isBelowMinimum: true,
      }),
    ).toBe('pickupOnlyHint')
  })

  it('says when delivery is chosen with cartons or packs (pickup only) in the cart', () => {
    expect(
      getSendHintKey({
        branches: [ready],
        branch: ready,
        hasOrder: true,
        hasPickupOnlyItems: true,
        isBelowMinimum: true,
      }),
    ).toBe('pickupOnlyItemsHint')
  })

  it('says when delivery is chosen for a place that is too far away', () => {
    expect(
      getSendHintKey({
        branches: [ready],
        branch: ready,
        hasOrder: true,
        isOutsideArea: true,
      }),
    ).toBe('outsideAreaHint')
  })

  it('gives no hint when the order can go to the chosen branch', () => {
    expect(
      getSendHintKey({
        branches: [ready, notReady],
        branch: ready,
        hasOrder: true,
      }),
    ).toBe(null)
  })
})
