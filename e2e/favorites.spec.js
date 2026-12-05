import { productHash } from '../src/lib/routes.js'
import { fillIn } from '../src/lib/text.js'
import {
  chooseBranch,
  fillCart,
  openSite,
  products,
  texts,
  waitForProducts,
} from './helpers.js'
import { expect, test } from './test.js'

const t = texts.ar
const [first, second] = products

function heart(page, product) {
  return page
    .locator('main')
    .getByRole('button', { name: `${t.favorites.add}: ${product.name}` })
    .first()
}

function headerFavorites(page, count) {
  return page.locator('header').getByRole('link', {
    name: fillIn(t.header.favoritesLabel, { count }),
  })
}

test('the heart on a card adds a favorite, the header counts it, and the favorites page lists it after a reload', async ({
  page,
}) => {
  await openSite(page, 'ar')
  await waitForProducts(page)
  await expect(headerFavorites(page, 0)).toBeVisible()

  await heart(page, first).click()
  const pressed = page
    .locator('main')
    .getByRole('button', { name: `${t.favorites.remove}: ${first.name}` })
    .first()
  await expect(pressed).toHaveAttribute('aria-pressed', 'true')
  // A favorite's heart is filled red.
  await expect(pressed.locator('svg')).toHaveClass(/fill-current/)
  await heart(page, second).click()
  await expect(headerFavorites(page, 2)).toBeVisible()

  await page.reload()
  await headerFavorites(page, 2).click()
  await expect(page.locator('main h1')).toHaveText(t.favorites.title)
  // The newest first.
  await expect(page.locator('main article h3')).toHaveText([
    second.name,
    first.name,
  ])

  // Taking the heart off removes it from the page.
  await page
    .locator('main')
    .getByRole('button', { name: `${t.favorites.remove}: ${second.name}` })
    .click()
  await expect(page.locator('main article h3')).toHaveText([first.name])
})

test('without favorites the page says how to add one', async ({ page }) => {
  await openSite(page, 'ar', './#/favorites')
  await expect(page.getByText(t.favorites.empty)).toBeVisible()
})

test('the product page has a heart with its words', async ({ page }) => {
  await openSite(page, 'ar', `./${productHash(first)}`)
  const button = page.getByRole('button', {
    name: t.favorites.add,
    exact: true,
  })
  await button.click()
  await expect(
    page.getByRole('button', { name: t.favorites.remove, exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(headerFavorites(page, 1)).toBeVisible()
})

test.describe('the last order', () => {
  test('a sent order can be ordered again: from the home page it fills the cart and opens it', async ({
    page,
    context,
  }) => {
    await context.route('https://wa.me/**', (route) =>
      route.fulfill({ body: 'WhatsApp' }),
    )
    await chooseBranch(page, 'pickup', 'al-mahamid')
    await fillCart(
      page,
      [
        { product: first, quantity: 2 },
        { product: second, quantity: 1 },
      ],
      'مناديل',
    )
    await openSite(page, 'ar', './#/cart')
    // No order has been sent yet.
    await expect(
      page.getByRole('heading', { name: t.reorder.title }),
    ).toHaveCount(0)

    const form = page.getByRole('form', { name: t.order.title })
    await form.getByLabel(t.order.name, { exact: true }).fill('أحمد')
    await form.getByLabel(t.order.phone, { exact: true }).fill('0551234567')
    await form.getByRole('radio', { name: t.payment.card }).check()
    const whatsAppPage = context.waitForEvent('page')
    await form.getByRole('button', { name: t.order.send }).click()
    await whatsAppPage
    // Once sent, the cart is empty and the page confirms the order.
    await expect(
      page.getByRole('heading', { name: t.order.confirmation.title }),
    ).toBeVisible()

    // The home page offers the order again.
    await page.locator('header').getByRole('link').first().click()
    const card = page.getByRole('region', { name: t.reorder.title })
    await expect(card).toContainText(
      fillIn(t.reorder.summary, { count: 3, date: '' }).replace(/\s*$/, ''),
    )
    await card.getByRole('button', { name: t.reorder.button }).click()
    await expect(page.locator('main h1')).toHaveText(t.cart.title)
    await expect(
      page.getByRole('region', { name: t.cart.items }).getByRole('link', {
        name: first.name,
      }),
    ).toBeVisible()
    await expect(page.getByLabel(t.order.extraItems)).toHaveValue('مناديل')
    await expect(
      page.getByText(fillIn(t.cart.itemCount, { count: 3 }), { exact: true }),
    ).toBeVisible()
  })

  test('on the cart page it adds to what is already there', async ({
    page,
  }) => {
    await page.addInitScript(
      (order) =>
        localStorage.setItem('bayariq-last-order', JSON.stringify(order)),
      {
        items: [{ product: first, quantity: 2 }],
        extraItems: '',
        sentOn: '2026-11-20',
      },
    )
    await fillCart(page, [{ product: first, quantity: 1 }])
    await openSite(page, 'ar', './#/cart')
    await page
      .getByRole('region', { name: t.reorder.title })
      .getByRole('button', { name: t.reorder.button })
      .click()
    await expect(page.getByText(t.reorder.added).first()).toBeVisible()
    await expect(
      page.getByText(fillIn(t.cart.itemCount, { count: 3 }), { exact: true }),
    ).toBeVisible()
  })
})
