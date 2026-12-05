import { productHash, searchHash } from '../src/lib/routes.js'
import {
  categoryProducts,
  chooseBranch,
  fillCart,
  openSite,
  products,
  texts,
  tokenColor,
} from './helpers.js'
import { expect, test } from './test.js'

// Cartons and packs are pickup only: the branches do not deliver them (scripts/sources/stock-report/pickupOnly.js).
// An Indomie carton of 40 packs, and a featured product that is delivered.
const carton = categoryProducts('canned').find(({ id }) => id === '1080021')
const single = products.find((product) => !product.pickupOnly)

function orderForm(page, language) {
  return page.getByRole('form', { name: texts[language].order.title })
}

test('the carton keeps its count and has the "pickup only" badge on its card and its page; Add still works', async ({
  page,
}) => {
  const t = texts.ar
  expect(carton.pickupOnly).toBe(true)
  expect(carton.name).toContain('40*70')
  await openSite(page, 'ar', `./${searchHash('اندومي دجاج بلدي كرتون')}`)
  const card = page.locator('article').filter({ hasText: carton.name })
  await expect(card.getByText(t.products.pickupOnly)).toBeVisible()
  // A product that is delivered has no badge.
  await expect(
    page
      .locator('article')
      .filter({ hasNotText: 'كرتون' })
      .first()
      .getByText(t.products.pickupOnly),
  ).toHaveCount(0)
  await card
    .getByRole('button', { name: `${t.cart.add}: ${carton.name}` })
    .click()
  await expect(card.getByText('1', { exact: true })).toBeVisible()

  await page.goto(`./${productHash(carton)}`)
  await expect(page.locator('main h1')).toHaveText(carton.name)
  // Right under the name, green on its soft tint, never red.
  const badge = page.locator('main h1 + span')
  await expect(badge).toHaveText(t.products.pickupOnly)
  await expect(badge).toHaveCSS(
    'background-color',
    await tokenColor(page, 'main-soft'),
  )
})

for (const language of ['ar', 'en']) {
  test(`delivery with a carton in the cart: the cart lists it, cannot send, and removing it clears the way (${language})`, async ({
    page,
  }) => {
    const t = texts[language]
    await page.setViewportSize({ width: 360, height: 800 })
    await chooseBranch(page, 'delivery', 'al-mahamid')
    await fillCart(page, [
      { product: carton, quantity: 1 },
      { product: single, quantity: 3 },
    ])
    await openSite(page, language, './#/cart')
    const form = orderForm(page, language)

    // The notice names the carton, and the send button waits for a choice.
    const notice = form.getByText(t.cart.pickupOnly.note).locator('..')
    await expect(notice).toBeVisible()
    await expect(notice.getByRole('listitem')).toHaveCount(1)
    await expect(notice.getByRole('listitem')).toContainText(carton.name)
    await expect(form.getByText(t.order.pickupOnlyItemsHint)).toBeVisible()
    await expect(
      form.getByRole('button', { name: t.order.send }),
    ).toBeDisabled()
    // The cart line carries the badge too.
    await expect(
      page
        .getByRole('region', { name: t.cart.items })
        .getByText(t.products.pickupOnly),
    ).toBeVisible()
    await notice.scrollIntoViewIfNeeded()
    await page.screenshot({
      path: `screenshots/cart-pickup-only-${language}-360.png`,
      fullPage: false,
    })

    // "Remove them": the carton goes, the rest stays, and the notice is gone.
    await form.getByRole('button', { name: t.cart.pickupOnly.remove }).click()
    await expect(form.getByText(t.cart.pickupOnly.note)).toHaveCount(0)
    await expect(page.getByRole('link', { name: carton.name })).toHaveCount(0)
    await expect(page.getByRole('link', { name: single.name })).toBeVisible()
    await expect(form.getByText(t.order.pickupOnlyItemsHint)).toHaveCount(0)
  })
}

test('switching the whole order to pickup sends the carton to the branch, and the message says pickup', async ({
  page,
  context,
}) => {
  const t = texts.ar
  await context.route('https://wa.me/**', (route) =>
    route.fulfill({ body: 'WhatsApp' }),
  )
  await chooseBranch(page, 'delivery', 'al-mahamid')
  await fillCart(page, [
    { product: carton, quantity: 1 },
    { product: single, quantity: 1 },
  ])
  await openSite(page, 'ar', './#/cart')
  const form = orderForm(page, 'ar')
  await form.getByRole('button', { name: t.cart.pickupOnly.switch }).click()
  await expect(
    form.getByRole('radio', { name: t.order.message.pickup }),
  ).toBeChecked()
  await expect(form.getByText(t.cart.pickupOnly.note)).toHaveCount(0)

  await form.getByLabel(t.order.name, { exact: true }).fill('أحمد')

  await form

    .getByLabel(t.order.phone, { exact: true })

    .fill('0551234567')
  await form.getByRole('radio', { name: t.payment.card }).check()
  const whatsAppPage = context.waitForEvent('page')
  await form.getByRole('button', { name: t.order.send }).click()
  const popup = await whatsAppPage
  await popup.waitForURL(/wa\.me/)
  const message = new URL(popup.url()).searchParams.get('text')
  expect(message).toContain(carton.name)
  expect(message).toContain(single.name)
  expect(message).toContain(
    `${t.order.message.method} ${t.order.message.pickup}`,
  )
})

for (const language of ['ar', 'en']) {
  test(`the delivery page says that cartons and packs are pickup only (${language})`, async ({
    page,
  }) => {
    await openSite(page, language, './#/delivery')
    await expect(
      page.getByText(texts[language].info.delivery.cartons),
    ).toBeVisible()
  })
}
