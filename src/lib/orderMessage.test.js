import { describe, expect, it } from 'vitest'
import ar from '../i18n/ar.json'
import { buildOrderMessage, buildWhatsAppUrl } from './orderMessage.js'

const labels = {
  greeting: 'Hello, I would like to order:',
  branch: 'Branch:',
  items: 'Items:',
  extraItems: 'Other items not on the list:',
  total: 'Estimated total:',
  pricedOnly: '(priced items only)',
  name: 'Name:',
  phone: 'Mobile:',
  orderNumber: 'Order number:',
  track: 'Track your order:',
  district: 'District:',
  method: 'Order type:',
  pickup: 'Pickup from the store',
  delivery: 'Delivery',
  deliveryFee: 'Delivery fee:',
  freeDelivery: 'Free',
  feeToConfirm: '{fees} depending on distance (the branch confirms)',
  distance: 'Distance to the branch: about {distance} km',
  totalWithDelivery: 'Total with delivery:',
  location: 'My location on the map:',
  time: 'Preferred time:',
  notes: 'Notes:',
  vatIncluded: '(15% VAT included)',
  payment: 'Payment:',
  card: 'card',
  cashExact: 'cash, exact amount',
  cashChange: 'cash, needs change for {note} SAR',
}

const units = { piece: 'piece', kg: 'kg' }
const milk = { name: 'حليب طازج 1 لتر', unit: 'piece', price: 4.5 }
const sweets = { name: 'حلويات', unit: 'kg', price: null }

// Product names sit between two invisible marks that keep them right to left.
const name = (product) => `\u2068${product.name}\u2069`

const fullCustomer = {
  name: ' Sara ',
  district: 'Al Hamdaniyah',
  method: 'delivery',
  payment: 'cash',
  change: 500,
  time: 'After 5 pm',
  notes: 'Ring the bell',
}
const shortCustomer = {
  name: 'Sara',
  district: '',
  method: 'pickup',
  payment: 'card',
  time: ' ',
  notes: '',
}

describe('buildOrderMessage', () => {
  it('puts the order number under the greeting and the mobile number under the name', () => {
    const message = buildOrderMessage({
      lines: [{ product: milk, quantity: 1 }],
      extraItems: '',
      customer: { ...shortCustomer, phone: ' 0551234567 ' },
      branch: 'Kilo 14 branch',
      delivery: null,
      language: 'en',
      labels,
      units,
      currency: 'SAR',
      orderNumber: 'K14-1024',
    }).split('\n')

    expect(message.slice(0, 2)).toEqual([
      'Hello, I would like to order:',
      'Order number: K14-1024',
    ])
    const name = message.indexOf('Name: Sara')
    expect(message.slice(name, name + 2)).toEqual([
      'Name: Sara',
      'Mobile: 0551234567',
    ])
  })

  it('ends with the tracking link when the order was saved, and has none otherwise', () => {
    const base = {
      lines: [{ product: milk, quantity: 1 }],
      extraItems: '',
      customer: shortCustomer,
      branch: 'Kilo 14 branch',
      delivery: null,
      language: 'en',
      labels,
      units,
      currency: 'SAR',
      orderNumber: 'K14-1024',
    }
    const url = 'https://example.com/shop/#/track/K14-1024?k=' + 'a'.repeat(64)
    const message = buildOrderMessage({ ...base, trackingUrl: url }).split('\n')
    expect(message.slice(-2)).toEqual(['', `Track your order: ${url}`])
    expect(buildOrderMessage(base)).not.toContain('Track your order')
  })

  it('leaves the order number out when the database did not answer', () => {
    const message = buildOrderMessage({
      lines: [{ product: milk, quantity: 1 }],
      extraItems: '',
      customer: shortCustomer,
      branch: 'Kilo 14 branch',
      delivery: null,
      language: 'en',
      labels,
      units,
      currency: 'SAR',
    })
    expect(message).not.toContain('Order number:')
    expect(message).not.toContain('Mobile:')
  })

  it('lists the items, the extra items, the total and the customer details', () => {
    const message = buildOrderMessage({
      lines: [
        { product: milk, quantity: 2 },
        { product: sweets, quantity: 1 },
      ],
      extraItems: ' Toothpaste ',
      customer: fullCustomer,
      branch: 'Kilo 14 branch',
      delivery: null,
      language: 'en',
      labels,
      units,
      currency: 'SAR',
    })

    expect(message).toBe(
      [
        'Hello, I would like to order:',
        '',
        'Items:',
        `- ${name(milk)} (piece) × 2 = 9 SAR`,
        `- ${name(sweets)} (kg) × 1`,
        '',
        'Other items not on the list:',
        'Toothpaste',
        '',
        'Estimated total: 9 SAR (15% VAT included) (priced items only)',
        '',
        'Branch: Kilo 14 branch',
        'Name: Sara',
        'District: Al Hamdaniyah',
        'Order type: Delivery',
        'Payment: cash, needs change for 500 SAR',
        'Preferred time: After 5 pm',
        'Notes: Ring the bell',
      ].join('\n'),
    )
  })

  it('uses the texts and the currency of the chosen language', () => {
    const message = buildOrderMessage({
      lines: [{ product: milk, quantity: 1 }],
      extraItems: '',
      customer: shortCustomer,
      branch: 'فرع الحمدانية',
      delivery: null,
      language: 'ar',
      labels,
      units: { piece: 'حبة', kg: 'كجم' },
      currency: 'ر.س',
    })

    expect(message).toContain(`- ${name(milk)} (حبة) × 1 = 4.50 ر.س`)
  })

  it('leaves out the total when nothing has a price, and empty optional fields', () => {
    const message = buildOrderMessage({
      lines: [{ product: sweets, quantity: 3 }],
      extraItems: '',
      customer: shortCustomer,
      branch: 'Al Hamdaniyah branch',
      delivery: null,
      language: 'en',
      labels,
      units,
      currency: 'SAR',
    })

    expect(message).toBe(
      [
        'Hello, I would like to order:',
        '',
        'Items:',
        `- ${name(sweets)} (kg) × 3`,
        '',
        'Branch: Al Hamdaniyah branch',
        'Name: Sara',
        'Order type: Pickup from the store',
        'Payment: card',
      ].join('\n'),
    )
  })

  it('works with only extra items and an empty cart', () => {
    const message = buildOrderMessage({
      lines: [],
      extraItems: 'Toothpaste',
      customer: shortCustomer,
      branch: 'Al Hamdaniyah branch',
      delivery: null,
      language: 'en',
      labels,
      units,
      currency: 'SAR',
    })

    expect(message).not.toContain('Items:')
    expect(message).toContain('Other items not on the list:\nToothpaste')
  })
})

describe('buildOrderMessage: VAT', () => {
  it('says next to the total, in Arabic, that the prices include 15% VAT', () => {
    const message = buildOrderMessage({
      lines: [{ product: { ...milk, price: 16.5 }, quantity: 2 }],
      extraItems: '',
      customer: shortCustomer,
      branch: 'فرع كيلو 14',
      delivery: null,
      language: 'ar',
      labels: ar.order.message,
      units: ar.products.units,
      currency: ar.currency,
    })
    expect(message.split('\n')).toContain(
      'الإجمالي التقريبي: 33 ر.س (شامل ضريبة القيمة المضافة 15%)',
    )
  })
})

describe('buildOrderMessage: payment', () => {
  function paymentLines(payment) {
    return buildOrderMessage({
      lines: [{ product: milk, quantity: 2 }],
      extraItems: '',
      customer: { ...shortCustomer, ...payment },
      branch: 'Kilo 14 branch',
      delivery: null,
      language: 'en',
      labels,
      units,
      currency: 'SAR',
    })
      .split('\n')
      .filter((line) => line.startsWith('Payment:'))
  }

  it('says card, cash with the exact amount, or cash with the note to change', () => {
    expect(paymentLines({ payment: 'card' })).toEqual(['Payment: card'])
    expect(paymentLines({ payment: 'cash', change: 'exact' })).toEqual([
      'Payment: cash, exact amount',
    ])
    expect(paymentLines({ payment: 'cash', change: 100 })).toEqual([
      'Payment: cash, needs change for 100 SAR',
    ])
  })

  it('writes the Arabic line the way the store asked for', () => {
    const message = buildOrderMessage({
      lines: [{ product: milk, quantity: 2 }],
      extraItems: '',
      customer: { ...shortCustomer, payment: 'cash', change: 500 },
      branch: 'فرع المحاميد',
      delivery: null,
      language: 'ar',
      labels: ar.order.message,
      units: ar.products.units,
      currency: ar.currency,
    })
    expect(message.split('\n')).toContain('الدفع: كاش، يحتاج صرف من 500 ريال')
  })
})

describe('buildOrderMessage: delivery', () => {
  // 20 milks are 90 SAR.
  function deliveryMessage(delivery) {
    return buildOrderMessage({
      lines: [{ product: milk, quantity: 20 }],
      extraItems: '',
      customer: fullCustomer,
      branch: 'Kilo 14 branch',
      delivery: { fees: '5 or 10 SAR', ...delivery },
      language: 'en',
      labels,
      units,
      currency: 'SAR',
    }).split('\n')
  }

  it('without a location, leaves the fee to the branch', () => {
    const message = deliveryMessage({
      fee: null,
      distanceKm: null,
      locationUrl: null,
    })
    expect(message).toContain(
      'Delivery fee: 5 or 10 SAR depending on distance (the branch confirms)',
    )
    expect(message.join('\n')).not.toContain('My location')
    expect(message.join('\n')).not.toContain('Total with delivery')
  })

  it('with a location, gives the fee, the total with it, the distance and the map link', () => {
    const message = deliveryMessage({
      fee: 10,
      distanceKm: 4.26,
      locationUrl: 'https://www.google.com/maps?q=21.5,39.2',
    })
    const start = message.indexOf('Order type: Delivery')
    expect(message.slice(start, start + 5)).toEqual([
      'Order type: Delivery',
      'Delivery fee: 10 SAR',
      'Total with delivery: 100 SAR',
      'Distance to the branch: about 4.3 km',
      'My location on the map: https://www.google.com/maps?q=21.5,39.2',
    ])
  })

  it('says when delivery is free', () => {
    const message = deliveryMessage({
      fee: 0,
      distanceKm: null,
      locationUrl: null,
    })
    expect(message).toContain('Delivery fee: Free')
  })
})

describe('buildWhatsAppUrl', () => {
  it('puts the encoded message after the number', () => {
    expect(buildWhatsAppUrl('966500000000', 'Hi\nA & B')).toBe(
      'https://wa.me/966500000000?text=Hi%0AA%20%26%20B',
    )
  })

  it('keeps Arabic text intact after decoding', () => {
    const url = new URL(
      buildWhatsAppUrl('966500000000', 'السلام عليكم\nحليب × 2'),
    )
    expect(url.searchParams.get('text')).toBe('السلام عليكم\nحليب × 2')
  })
})

describe('buildOrderMessage: cartons and packs (pickup only)', () => {
  const carton = {
    name: 'اندومي دجاج كرتون صغير 40*70 جم',
    unit: 'carton',
    price: 48,
    pickupOnly: true,
  }
  const cartonUnits = { ...units, carton: 'carton' }
  function message(delivery) {
    return buildOrderMessage({
      lines: [
        { product: milk, quantity: 2 },
        { product: carton, quantity: 1 },
      ],
      extraItems: '',
      customer: fullCustomer,
      branch: 'Kilo 14 branch',
      delivery,
      language: 'en',
      labels,
      units: cartonUnits,
      currency: 'SAR',
    })
  }

  it('never puts a pickup-only product in a delivery message, nor in its total', () => {
    const delivery = message({ fee: 5, fees: '5 or 10 SAR', distanceKm: 2 })
    expect(delivery).not.toContain(carton.name)
    expect(delivery).toContain(milk.name)
    expect(delivery).toContain('Estimated total: 9 SAR')
  })

  it('keeps it in a pickup message', () => {
    const pickup = message(null)
    expect(pickup).toContain(carton.name)
    expect(pickup).toContain('Estimated total: 57 SAR')
  })
})
