import { formatPrice } from '../src/lib/price.js'
import { fillIn } from '../src/lib/text.js'
import {
  addButton,
  branchLabel,
  chooseBranch,
  fillCart,
  openSite,
  products,
  store,
  texts,
} from './helpers.js'
import { expect, test } from './test.js'

const t = texts.ar
const [first, second] = products

// The cart link in the header (from md up; Playwright's default window is 1280px wide).
function headerCart(page, count, total) {
  return page.locator('header').getByRole('link', {
    name: fillIn(t.header.cartLabel, {
      count,
      total: formatPrice(total, t.currency),
    }),
  })
}

function orderForm(page, language = 'ar') {
  return page.getByRole('form', { name: texts[language].order.title })
}

function cartItems(page) {
  return page.getByRole('region', { name: t.cart.items })
}

test('adding products updates the cart count and total, is announced, and survives a reload', async ({
  page,
}) => {
  await openSite(page, 'ar')
  await addButton(page, first).click()
  await page
    .locator('main')
    .getByRole('button', { name: `${t.cart.increase} ${first.name}` })
    .first()
    .click()
  await addButton(page, second).click()
  const total = first.price * 2 + second.price
  await expect(headerCart(page, 3, total)).toBeVisible()
  await expect(
    page.getByRole('status').filter({ hasText: t.cart.added }),
  ).toHaveText(`${t.cart.added} ${second.name} (1)`)

  await page.reload()
  await expect(headerCart(page, 3, total)).toBeVisible()
})

test('the cart page changes quantities, removes products and remembers the note for unlisted items', async ({
  page,
}) => {
  await fillCart(page, [
    { product: first, quantity: 1 },
    { product: second, quantity: 1 },
  ])
  await openSite(page, 'ar', './#/cart')
  const items = cartItems(page)
  await expect(items.getByRole('link', { name: first.name })).toBeVisible()

  await items
    .getByRole('button', { name: `${t.cart.increase} ${first.name}` })
    .click()
  await expect(
    page.getByRole('status').filter({ hasText: t.cart.quantityChanged }),
  ).toHaveText(`${t.cart.quantityChanged} ${first.name} (2)`)
  await expect(
    items.getByText(formatPrice(first.price * 2, t.currency)),
  ).toBeVisible()

  await items
    .getByRole('button', { name: `${t.cart.remove} ${second.name}` })
    .click()
  await expect(items.getByRole('link', { name: second.name })).toHaveCount(0)

  // The cart is saved in the browser: going to another page and back keeps it. (A reload would
  // run fillCart again.)
  await page.getByLabel(t.order.extraItems).fill('معجون أسنان')
  expect(
    await page.evaluate(() => localStorage.getItem('bayariq-cart')),
  ).toContain('معجون أسنان')
  await page
    .locator('header')
    .getByRole('link', { name: store.name_ar })
    .click()
  await page.goBack()
  await expect(page.getByLabel(t.order.extraItems)).toHaveValue('معجون أسنان')
  await expect(items.getByRole('link', { name: first.name })).toBeVisible()

  await page.getByRole('button', { name: t.cart.clear }).click()
  await expect(items.getByText(t.cart.empty)).toBeVisible()
  await expect(page.getByLabel(t.order.extraItems)).toHaveValue('')
})

test('the empty cart links back to the home page', async ({ page }) => {
  await openSite(page, 'ar', './#/cart')
  await expect(page.getByText(t.cart.empty)).toBeVisible()
  await page.getByRole('link', { name: t.cart.browse }).click()
  await expect(page).toHaveURL(/#\/$/)
})

test('a cart saved days ago shows the prices of today, without products that are gone', async ({
  page,
}) => {
  await fillCart(page, [
    { product: { ...first, price: 1 }, quantity: 2 },
    {
      product: { ...first, id: 'gone', name: 'منتج قديم', price: 1 },
      quantity: 1,
    },
  ])
  await openSite(page, 'ar', './#/cart')
  await expect(
    orderForm(page).getByText(t.cart.subtotal).locator('..'),
  ).toContainText(formatPrice(first.price * 2, t.currency))
  await expect(page.getByText('منتج قديم')).toHaveCount(0)
  await expect(headerCart(page, 2, first.price * 2)).toBeVisible()
})

test('a cart saved by the first version of the site starts empty instead of breaking the page', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'bayariq-cart',
      JSON.stringify({ items: { 'fresh-milk': 2 }, extraItems: 'مناديل' }),
    ),
  )
  await openSite(page, 'ar', './#/cart')
  await expect(page.getByText(t.cart.empty)).toBeVisible()
  await expect(page.getByLabel(t.order.extraItems)).toHaveValue('مناديل')
})

for (const language of ['ar', 'en']) {
  for (const branch of store.branches) {
    test(`"send order" opens the WhatsApp of ${branch.id} with the order (${language})`, async ({
      page,
      context,
    }) => {
      const text = texts[language]
      const label = branchLabel(branch, language)
      // Answer wa.me locally so the test never leaves the machine.
      await context.route('https://wa.me/**', (route) =>
        route.fulfill({ body: 'WhatsApp' }),
      )
      await chooseBranch(page, 'pickup', branch.id)
      await fillCart(page, [{ product: first, quantity: 1 }])
      await openSite(page, language, './#/cart')
      const form = orderForm(page, language)
      await expect(form).toContainText(label)
      await form.getByLabel(text.order.name, { exact: true }).fill('أحمد')
      await form
        .getByLabel(text.order.phone, { exact: true })
        .fill('0551234567')
      await form.getByRole('radio', { name: text.payment.card }).check()

      const whatsAppPage = context.waitForEvent('page')
      await form.getByRole('button', { name: text.order.send }).click()
      const popup = await whatsAppPage
      await popup.waitForURL(/wa\.me/)

      const url = new URL(popup.url())
      const message = url.searchParams.get('text')
      expect(url.pathname).toBe(`/${branch.whatsapp}`)
      expect(message).toContain(first.name)
      expect(message).toContain(formatPrice(first.price, text.currency))
      expect(message).toContain('أحمد')
      expect(message).toContain(label)
      expect(message).toContain(text.order.message.pickup)
      expect(message).toContain(
        `${text.order.message.payment} ${text.order.message.card}`,
      )
    })
  }
}

test('the cart says prices include VAT, next to the totals', async ({
  page,
}) => {
  await fillCart(page, [{ product: first, quantity: 1 }])
  await openSite(page, 'ar', './#/cart')
  await expect(
    orderForm(page).getByText('الأسعار شاملة ضريبة القيمة المضافة'),
  ).toBeVisible()
})

test('payment is asked for: cash or card, and for cash only the notes above the total, and it goes into the message', async ({
  page,
  context,
}) => {
  await context.route('https://wa.me/**', (route) =>
    route.fulfill({ body: 'WhatsApp' }),
  )
  // Between 50 and 100 SAR, picked up: change from 100, 200 or 500, not from 50.
  const quantity = Math.ceil(51 / first.price)
  const total = first.price * quantity
  expect(total).toBeGreaterThan(50)
  expect(total).toBeLessThan(100)
  await chooseBranch(page, 'pickup', store.branches[0].id)
  await fillCart(page, [{ product: first, quantity }])
  await openSite(page, 'ar', './#/cart')
  const form = orderForm(page)
  await form.getByLabel(t.order.name, { exact: true }).fill('أحمد')
  await form.getByLabel(t.order.phone, { exact: true }).fill('0551234567')

  // Without a payment method the order is not sent.
  const cash = form.getByRole('radio', { name: t.payment.cash })
  await form.getByRole('button', { name: t.order.send }).click()
  expect(await cash.evaluate((input) => input.validity.valueMissing)).toBe(true)

  await expect(form.getByRole('group', { name: t.payment.change })).toHaveCount(
    0,
  )
  await cash.check()
  const change = form.getByRole('group', { name: t.payment.change })
  await expect(change.getByRole('radio')).toHaveCount(4)
  await expect(
    change.getByRole('radio', { name: t.payment.exact }),
  ).toBeVisible()
  for (const note of [100, 200, 500]) {
    await expect(
      change.getByRole('radio', {
        name: fillIn(t.payment.changeFrom, { note }),
      }),
    ).toBeVisible()
  }
  await expect(
    change.getByRole('radio', {
      name: fillIn(t.payment.changeFrom, { note: 50 }),
    }),
  ).toHaveCount(0)

  await change
    .getByRole('radio', { name: fillIn(t.payment.changeFrom, { note: 500 }) })
    .check()
  const whatsAppPage = context.waitForEvent('page')
  await form.getByRole('button', { name: t.order.send }).click()
  const popup = await whatsAppPage
  await popup.waitForURL(/wa\.me/)
  const message = new URL(popup.url()).searchParams.get('text')
  expect(message.split('\n')).toContain('الدفع: كاش، يحتاج صرف من 500 ريال')
})

test('a cash order of the exact amount says so in the message, and card needs no change question', async ({
  page,
  context,
}) => {
  await context.route('https://wa.me/**', (route) =>
    route.fulfill({ body: 'WhatsApp' }),
  )
  await chooseBranch(page, 'pickup', store.branches[0].id)
  // Over 500 SAR: no note is larger, so only "exact amount" is offered.
  await fillCart(page, [
    { product: first, quantity: Math.ceil(501 / first.price) },
  ])
  await openSite(page, 'en', './#/cart')
  const en = texts.en
  const form = orderForm(page, 'en')
  await form.getByLabel(en.order.name, { exact: true }).fill('Ahmed')
  await form.getByLabel(en.order.phone, { exact: true }).fill('0551234567')
  await form.getByRole('radio', { name: en.payment.cash }).check()
  const change = form.getByRole('group', { name: en.payment.change })
  await expect(change.getByRole('radio')).toHaveCount(1)
  await change.getByRole('radio', { name: en.payment.exact }).check()
  await form.getByRole('radio', { name: en.payment.card }).check()
  await expect(
    form.getByRole('group', { name: en.payment.change }),
  ).toHaveCount(0)
  await form.getByRole('radio', { name: en.payment.cash }).check()

  const whatsAppPage = context.waitForEvent('page')
  await form.getByRole('button', { name: en.order.send }).click()
  const popup = await whatsAppPage
  await popup.waitForURL(/wa\.me/)
  const message = new URL(popup.url()).searchParams.get('text')
  expect(message.split('\n')).toContain('Payment: cash, exact amount')
})

test.describe('without a branch chosen', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('the cart asks for a branch before the order can be sent, and opens the chooser', async ({
    page,
  }) => {
    await fillCart(page, [{ product: first, quantity: 1 }])
    await page.goto('./#/cart')
    // The first-visit dialog opens a moment after the page; close it once it is really there
    // (an Escape pressed before it opens would leave it covering the form on a slow machine).
    const chooser = page.getByRole('dialog', { name: t.chooser.title })
    await expect(chooser).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(chooser).toBeHidden()
    const form = orderForm(page)
    await expect(form.getByText(t.order.noBranch)).toBeVisible()
    await expect(
      form.getByRole('button', { name: t.order.send }),
    ).toBeDisabled()
    await expect(form.getByText(t.order.chooseBranch)).toBeVisible()
    await form.getByRole('button', { name: t.order.chooseBranchButton }).click()
    await expect(
      page.getByRole('dialog', { name: t.chooser.title }),
    ).toBeVisible()
  })
})

test('an empty order cannot be sent', async ({ page }) => {
  await openSite(page, 'ar', './#/cart')
  const form = orderForm(page)
  await expect(form.getByRole('button', { name: t.order.send })).toBeDisabled()
  await expect(form.getByText(t.order.emptyHint)).toBeVisible()
})
