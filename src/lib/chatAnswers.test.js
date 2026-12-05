import { describe, expect, it } from 'vitest'
import realStore from '../data/store.json'
import ar from '../i18n/ar.json'
import en from '../i18n/en.json'
import { buildAnswer, getQuestionLabel, MAX_PRODUCTS } from './chatAnswers.js'
import { TOPICS } from './chatQuestions.js'
import { formatDate } from './offers.js'
import { prepareProducts } from './productSearch.js'
import { fillIn } from './text.js'

// A branch whose details are all still NEEDS-AHMED.
const comingSoonBranch = {
  id: 'north',
  name_ar: 'السوق',
  name_en: 'The store',
  district_ar: 'الشمال',
  district_en: 'North',
  phone: 'NEEDS-AHMED',
  whatsapp: 'NEEDS-AHMED',
  hours: 'NEEDS-AHMED',
  address_ar: 'NEEDS-AHMED',
  address_en: 'NEEDS-AHMED',
  mapsUrl: 'NEEDS-AHMED',
  delivers: 'NEEDS-AHMED',
}

// A branch with every detail filled in. The numbers are made up for this test only.
const filledBranch = {
  id: 'south',
  name_ar: 'السوق',
  name_en: 'The store',
  district_ar: 'الجنوب',
  district_en: 'South',
  phone: '+966 12 000 0000',
  whatsapp: '966500000000',
  hours: [
    {
      days_ar: 'السبت إلى الخميس',
      days_en: 'Saturday to Thursday',
      time_ar: '7 ص – 11 م',
      time_en: '7 am – 11 pm',
    },
  ],
  address_ar: 'شارع التجربة',
  address_en: 'Test Street',
  mapsUrl: 'https://maps.example.com/south',
  delivers: true,
}

const delivery = {
  zones: [
    { maxKm: 3, fee: 5, time_ar: '10 دقائق', time_en: '10 minutes' },
    { maxKm: 5, fee: 10, time_ar: '15 دقيقة', time_en: '15 minutes' },
  ],
  minimumOrder: 20,
  freeFrom: 200,
  hours: [
    {
      days_ar: 'الجمعة',
      days_en: 'Friday',
      time_ar: '1:30 – 12',
      time_en: '1:30 PM – 12 AM',
    },
  ],
}

const payment = { methods: ['cash', 'card'], changeNotes: [50, 100, 200, 500] }

const store = {
  name_ar: 'السوق',
  name_en: 'The store',
  delivery,
  payment,
  returnDays: 3,
  branches: [comingSoonBranch, filledBranch],
}

// Two featured products, and more juices than one answer shows.
const products = prepareProducts([
  { id: 'milk', name: 'حليب المراعي طازج', price: 14.5, featured: true },
  { id: 'tea', name: 'شاي ربيع', price: 5, featured: true },
  ...Array.from({ length: MAX_PRODUCTS + 1 }, (_, index) => ({
    id: `juice-${index}`,
    name: `عصير ${index}`,
    price: 3,
  })),
])

const offers = [
  {
    id: 'late',
    title_ar: 'عرض الشتاء',
    title_en: 'Winter offer',
    validUntil: '2026-12-31',
  },
  {
    id: 'ended',
    title_ar: 'عرض انتهى',
    title_en: 'Ended offer',
    validUntil: '2026-01-01',
  },
  {
    id: 'soon',
    title_ar: 'عرض الأسبوع',
    title_en: 'Week offer',
    validUntil: '2026-11-10',
  },
]

// 5 November 2026: the "ended" offer is over, the other two are not.
const now = new Date(2026, 10, 5)

function context(language = 'ar', changes = {}) {
  const t = language === 'ar' ? ar : en
  return { store, offers, products, t, language, now, ...changes }
}

function answer(question, language, changes) {
  return buildAnswer(question, context(language, changes))
}

function branchLabel(branch, language = 'ar') {
  const t = language === 'ar' ? ar : en
  return fillIn(t.contact.branch, { district: branch[`district_${language}`] })
}

const MORE_QUESTIONS = [{ topic: 'menu' }]

describe('buildAnswer: questions about one branch', () => {
  it.each(['hours', 'delivery', 'contact'])(
    '%s without a branch asks which one, with one chip per branch',
    (topic) => {
      expect(answer({ topic })).toEqual({
        text: ar.chat.whichBranch,
        chips: [
          { topic, branchId: 'north' },
          { topic, branchId: 'south' },
        ],
      })
    },
  )

  it('says how many branches there are before asking which location', () => {
    expect(answer({ topic: 'branches' }).text).toBe(
      fillIn(ar.chat.branchList, { count: 2 }),
    )
  })

  it('asks again when the branch id is not in store.json', () => {
    expect(answer({ topic: 'hours', branchId: 'nowhere' }).text).toBe(
      ar.chat.whichBranch,
    )
  })
})

describe('buildAnswer: details that are still missing', () => {
  const north = branchLabel(comingSoonBranch)

  it.each([
    ['hours', 'hoursComingSoon'],
    ['branches', 'addressComingSoon'],
    ['delivery', 'deliveryComingSoon'],
    ['contact', 'contactComingSoon'],
  ])(
    '%s says politely that it is coming soon, with no buttons',
    (topic, key) => {
      const result = answer({ topic, branchId: 'north' })
      expect(result.text).toBe(fillIn(ar.chat[key], { branch: north }))
      expect(result.links ?? []).toEqual([])
      expect(result.list).toBeUndefined()
      expect(result.chips).toEqual(MORE_QUESTIONS)
    },
  )

  it('treats empty or absent details like NEEDS-AHMED', () => {
    const bare = {
      id: 'bare',
      district_ar: 'الوسط',
      district_en: 'Center',
      hours: [],
      phone: '',
      whatsapp: null,
    }
    const name = branchLabel(bare)
    const changes = { store: { delivery, branches: [bare] } }
    const ask = (topic) => answer({ topic, branchId: 'bare' }, 'ar', changes)

    expect(ask('hours').text).toBe(
      fillIn(ar.chat.hoursComingSoon, { branch: name }),
    )
    expect(ask('branches').text).toBe(
      fillIn(ar.chat.addressComingSoon, { branch: name }),
    )
    expect(ask('delivery').text).toBe(
      fillIn(ar.chat.deliveryComingSoon, { branch: name }),
    )
    expect(ask('contact')).toEqual({
      text: fillIn(ar.chat.contactComingSoon, { branch: name }),
      chips: MORE_QUESTIONS,
    })
  })

  it('never shows NEEDS-AHMED for any question about the real branches, in both languages', () => {
    for (const language of ['ar', 'en']) {
      for (const topic of [
        ...TOPICS,
        'products',
        'greeting',
        'menu',
        'thanks',
        'unknown',
      ]) {
        for (const branch of [undefined, ...realStore.branches]) {
          const question = { topic, branchId: branch?.id, query: 'حليب' }
          const result = answer(question, language, { store: realStore })
          expect(JSON.stringify(result)).not.toContain('NEEDS-AHMED')
        }
      }
    }
  })
})

describe('buildAnswer: details that are filled in', () => {
  const south = branchLabel(filledBranch)
  const whatsApp = {
    type: 'whatsapp',
    href: 'https://wa.me/966500000000',
    label: fillIn(ar.chat.messageBranch, { branch: south }),
  }

  it('lists the opening hours, with a button to message the branch', () => {
    expect(answer({ topic: 'hours', branchId: 'south' })).toEqual({
      text: fillIn(ar.chat.hours, { branch: south }),
      list: ['السبت إلى الخميس: 7 ص – 11 م'],
      links: [whatsApp],
      chips: MORE_QUESTIONS,
    })
  })

  it('gives the address with Google Maps and WhatsApp buttons', () => {
    expect(answer({ topic: 'branches', branchId: 'south' })).toEqual({
      text: fillIn(ar.chat.address, { branch: south, address: 'شارع التجربة' }),
      links: [
        {
          type: 'map',
          href: 'https://maps.example.com/south',
          label: ar.contact.openInMaps,
        },
        whatsApp,
      ],
      chips: MORE_QUESTIONS,
    })
  })

  it('says the branch delivers, with the fee of each zone, the minimum, free delivery and the hours', () => {
    expect(answer({ topic: 'delivery', branchId: 'south' })).toEqual({
      text: fillIn(ar.chat.delivers, { branch: south }),
      list: [
        'حتى 3 كم من الفرع: 5 ر.س، ويصل خلال 10 دقائق',
        'من 3 إلى 5 كم: 10 ر.س، ويصل خلال 15 دقيقة',
        'أقل طلب للتوصيل: 20 ر.س',
        'توصيل مجاني للطلبات من 200 ر.س فأكثر',
        'أوقات التوصيل، الجمعة: 1:30 – 12',
        'الدفع عند الاستلام: كاش أو شبكة',
        'الكراتين والشدّات للاستلام من الفرع فقط ولا يشملها التوصيل.',
      ],
      note: fillIn(ar.chat.deliveryTooFar, { km: 5 }),
      links: [whatsApp],
      chips: MORE_QUESTIONS,
    })
    expect(
      answer({ topic: 'delivery', branchId: 'south' }, 'en').list,
    ).toContain('Free delivery for orders of 200 SAR or more')
    expect(
      answer({ topic: 'delivery', branchId: 'south' }, 'en').list,
    ).toContain(
      'Cartons and multipacks are for pickup at the branch only; delivery does not include them.',
    )
  })

  it('says when a branch does not deliver, and that pickup works', () => {
    const changes = {
      store: { ...store, branches: [{ ...filledBranch, delivers: false }] },
    }
    expect(
      answer({ topic: 'delivery', branchId: 'south' }, 'ar', changes).text,
    ).toBe(fillIn(ar.chat.noDelivery, { branch: south }))
    expect(ar.chat.noDelivery).toContain(
      'التوصيل غير متاح من هذا الفرع حاليًا، وسيتوفر قريبًا. يمكنك الاستلام من الفرع أو اختيار فرع آخر للتوصيل.',
    )
  })

  it('puts the name on its sign in front of a branch with another name', () => {
    const other = { ...filledBranch, name_ar: 'سوق آخر', name_en: 'Other' }
    const changes = { store: { ...store, branches: [other] } }
    expect(
      getQuestionLabel(
        { topic: 'hours', branchId: 'south' },
        context('ar', changes),
      ),
    ).toBe('سوق آخر - فرع الجنوب')
  })

  it('gives the phone number, kept left to right, and buttons to message and call', () => {
    const result = answer({ topic: 'contact', branchId: 'south' })
    expect(result.text).toBe(fillIn(ar.chat.contact, { branch: south }))
    expect(result.list).toEqual([
      fillIn(ar.chat.phone, { phone: '\u2066+966 12 000 0000\u2069' }),
    ])
    expect(result.links).toEqual([
      whatsApp,
      {
        type: 'call',
        href: 'tel:+966120000000',
        label: fillIn(ar.chat.callBranch, { branch: south }),
      },
    ])
  })

  it('answers in English when the site is in English', () => {
    expect(answer({ topic: 'hours', branchId: 'south' }, 'en')).toMatchObject({
      text: fillIn(en.chat.hours, { branch: branchLabel(filledBranch, 'en') }),
      list: ['Saturday to Thursday: 7 am – 11 pm'],
    })
  })
})

describe('buildAnswer: questions about the whole store', () => {
  it('explains how to order, with an "Open the cart" button', () => {
    const result = answer({ topic: 'order' })
    expect(result.text).toBe(ar.chat.orderIntro)
    expect(result.steps).toHaveLength(ar.chat.orderSteps.length)
    expect(result.steps.at(-1)).toContain(ar.order.send)
    expect(result.showCart).toBe(true)
    // The south branch takes WhatsApp orders, so there is no "coming soon" note.
    expect(result.note).toBeUndefined()
  })

  it('adds a "coming soon" note while no branch has a WhatsApp number', () => {
    const changes = { store: { branches: [comingSoonBranch] } }
    expect(answer({ topic: 'order' }, 'ar', changes).note).toBe(
      ar.order.whatsappComingSoon,
    )
  })

  it('lists only the offers that have not ended, soonest ending first', () => {
    expect(answer({ topic: 'offers' }).list).toEqual([
      fillIn(ar.chat.offerLine, {
        title: 'عرض الأسبوع',
        date: formatDate('2026-11-10', ar.dateLocale),
      }),
      fillIn(ar.chat.offerLine, {
        title: 'عرض الشتاء',
        date: formatDate('2026-12-31', ar.dateLocale),
      }),
    ])
  })

  it('says offers are coming soon when none is running', () => {
    expect(answer({ topic: 'offers' }, 'ar', { offers: [] })).toEqual({
      text: ar.chat.noOffers,
      chips: MORE_QUESTIONS,
    })
  })

  it('says how to pay, and asks cash payers about change', () => {
    expect(answer({ topic: 'payment' })).toEqual({
      text: 'الدفع عند الاستلام أو التوصيل: كاش أو شبكة.',
      note: 'إذا دفعت كاش، اختر في السلة هل تحتاج صرفًا من 50 أو 100 أو 200 أو 500 ريال.',
      chips: MORE_QUESTIONS,
    })
    expect(answer({ topic: 'payment' }, 'en').text).toBe(
      'You pay on delivery or pickup: Cash or Card.',
    )
  })

  it('gives the returns rules: within 3 days of the purchase, with the invoice', () => {
    expect(answer({ topic: 'returns' })).toEqual({
      text: 'نقبل الاسترجاع أو الاستبدال خلال 3 أيام كحد أقصى من تاريخ الشراء، وبوجود الفاتورة فقط.',
      chips: MORE_QUESTIONS,
    })
  })

  it('says payment and returns are coming soon while they are not in store.json', () => {
    const changes = {
      store: { ...store, payment: undefined, returnDays: 'NEEDS-AHMED' },
    }
    expect(answer({ topic: 'payment' }, 'ar', changes).text).toBe(
      ar.chat.paymentComingSoon,
    )
    expect(answer({ topic: 'returns' }, 'ar', changes).text).toBe(
      ar.chat.returnsComingSoon,
    )
  })

  it('says the social accounts are coming soon', () => {
    expect(answer({ topic: 'social' })).toEqual({
      text: ar.chat.social,
      chips: MORE_QUESTIONS,
    })
    expect(ar.chat.social).toContain('قريبًا')
    expect(en.chat.social).toContain('coming soon')
    expect(ar.chat.noOffers).toContain('قريبًا')
    expect(en.chat.noOffers).toContain('coming soon')
  })

  it('shows the featured products as examples', () => {
    expect(answer({ topic: 'featured' })).toEqual({
      text: ar.chat.featured,
      products: products.slice(0, 2),
      note: ar.chat.moreFeatured,
      chips: MORE_QUESTIONS,
    })
  })

  it('shows the featured list of the chosen branch when the page has one', () => {
    const chosen = [{ id: 'oil', name: 'زيت', price: 20 }]
    expect(
      answer({ topic: 'featured' }, 'ar', { featured: chosen }).products,
    ).toEqual(chosen)
  })

  it('says the products could not be loaded when there are no featured ones', () => {
    expect(answer({ topic: 'featured' }, 'ar', { products: [] }).text).toBe(
      ar.products.loadFailed,
    )
  })

  it('shows the products found, at most MAX_PRODUCTS, with a note when there are more', () => {
    expect(answer({ topic: 'products', query: 'حليب' }).products).toEqual([
      products[0],
    ])

    const juices = answer({ topic: 'products', query: 'عصير' })
    expect(juices.text).toBe(ar.chat.products)
    expect(juices.products).toHaveLength(MAX_PRODUCTS)
    expect(juices.note).toBe(ar.chat.moreProducts)
  })

  it('points to the cart box for a product that is not on the list', () => {
    expect(answer({ topic: 'products', query: 'بيبسي' })).toEqual({
      text: fillIn(ar.chat.noProducts, { extraItems: ar.order.extraItems }),
      showCart: true,
      chips: MORE_QUESTIONS,
    })
  })
})

describe('buildAnswer: greetings and short replies', () => {
  it.each(['greeting', 'menu', 'thanks', 'unknown'])(
    '%s shows one chip per topic',
    (topic) => {
      expect(answer({ topic })).toEqual({
        text: ar.chat[topic],
        chips: TOPICS.map((item) => ({ topic: item })),
      })
    },
  )

  it('treats a topic it does not know as not understood', () => {
    expect(answer({ topic: 'weather' }).text).toBe(ar.chat.unknown)
  })
})

describe('getQuestionLabel', () => {
  it('names the branch on a branch chip, and the topic on the others', () => {
    expect(
      getQuestionLabel({ topic: 'hours', branchId: 'north' }, context()),
    ).toBe(branchLabel(comingSoonBranch))
    expect(getQuestionLabel({ topic: 'delivery' }, context())).toBe(
      ar.chat.topics.delivery,
    )
    expect(getQuestionLabel({ topic: 'menu' }, context())).toBe(
      ar.chat.moreQuestions,
    )
    expect(getQuestionLabel({ topic: 'offers' }, context('en'))).toBe(
      en.chat.topics.offers,
    )
  })

  it('has a label in both languages for every topic', () => {
    for (const t of [ar, en]) {
      for (const topic of TOPICS) expect(t.chat.topics[topic]).toBeTruthy()
    }
  })
})
