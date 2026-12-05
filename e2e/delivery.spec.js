import { formatFees, getLocationUrl, getMaxKm } from '../src/lib/delivery.js'
import { formatPrice } from '../src/lib/price.js'
import { fillIn } from '../src/lib/text.js'
import {
  branchLabel,
  chooseBranch,
  fillCart,
  findLowContrastText,
  openSite,
  products,
  store,
  texts,
} from './helpers.js'
import { expect, test } from './test.js'

const t = texts.ar
const d = t.order.delivery
const { delivery } = store
const [branch, otherBranch] = store.branches
const price = (amount) => formatPrice(amount, t.currency)

// A featured product with a whole price, so any total is a whole number of it.
const product = products.find((item) => item.price === 5)
// How long a delivery takes in the zone of that many km ("time_ar" in store.json).
const timeAt = (km) => delivery.zones.find((zone) => km <= zone.maxKm).time_ar

// About `km` north of a branch: one degree of latitude is about 111.2 km.
function kmNorthOf({ latitude, longitude }, km) {
  return { latitude: latitude + km / 111.195, longitude }
}

// Opens the cart page with `total` SAR of products, and delivery from a branch chosen.
async function openOrder(page, total, chosen = branch) {
  await fillCart(page, [{ product, quantity: total / product.price }])
  await chooseBranch(page, 'delivery', chosen.id)
  await openSite(page, 'ar', './#/cart')
  return page.getByRole('form', { name: t.order.title })
}

function radio(form, method) {
  return form.getByRole('radio', { name: t.order.message[method] })
}

function locationButton(form) {
  return form.getByRole('button', { name: d.useLocation })
}

function sendButton(form) {
  return form.getByRole('button', { name: t.order.send })
}

function sumLine(form, label) {
  return form.locator('dt', { hasText: label }).locator('..')
}

// Fills in the name and the district, pays by card, sends the order, and gives the WhatsApp
// address it opened.
async function send(form, context) {
  await context.route('https://wa.me/**', (route) =>
    route.fulfill({ body: 'WhatsApp' }),
  )
  await form.getByLabel(t.order.name, { exact: true }).fill('أحمد')
  await form.getByLabel(t.order.phone, { exact: true }).fill('0551234567')
  await form.getByLabel(t.order.district, { exact: true }).fill('المحاميد')
  await form.getByRole('radio', { name: t.payment.card }).check()
  const whatsAppPage = context.waitForEvent('page')
  await sendButton(form).click()
  const popup = await whatsAppPage
  await popup.waitForURL(/wa\.me/)
  return new URL(popup.url())
}

test('the rules are 5 SAR up to 3 km, 10 SAR up to 5 km, from 20 SAR, free from 200 SAR', () => {
  expect(delivery.zones.map(({ maxKm, fee }) => [maxKm, fee])).toEqual([
    [3, 5],
    [5, 10],
  ])
  expect(delivery.minimumOrder).toBe(20)
  expect(delivery.freeFrom).toBe(200)
})

test('below 20 SAR a delivery cannot be sent: the cart says what is missing and offers pickup', async ({
  page,
}) => {
  const form = await openOrder(page, 15)
  await expect(radio(form, 'delivery')).toBeChecked()
  await expect(
    form.getByText(
      fillIn(d.minimum, { minimum: price(20), missing: price(5) }),
    ),
  ).toBeVisible()
  await expect(sendButton(form)).toBeDisabled()
  await expect(form.getByText(t.order.belowMinimumHint)).toBeVisible()

  await form.getByRole('button', { name: d.choosePickup }).click()
  await expect(radio(form, 'pickup')).toBeChecked()
  await expect(sendButton(form)).toBeEnabled()
  // The header shows the new choice too.
  await expect(page.locator('header + div')).toContainText(
    fillIn(t.branchBar.pickup, { branch: branchLabel(branch) }),
  )
})

test('from exactly 20 SAR a delivery can be sent', async ({ page }) => {
  const form = await openOrder(page, 20)
  await expect(radio(form, 'delivery')).toBeChecked()
  await expect(form.getByText(t.order.belowMinimumHint)).toHaveCount(0)
  await expect(sendButton(form)).toBeEnabled()
})

test('without a location the fee is "5 or 10 SAR", the total is before delivery, and the message leaves the fee to the branch', async ({
  page,
  context,
}) => {
  const form = await openOrder(page, 60)
  const fees = formatFees(delivery, 'ar', t.currency)
  await expect(form.getByText(fillIn(d.feeUnknown, { fees }))).toBeVisible()
  await expect(sumLine(form, t.cart.deliveryFee)).toContainText(
    fillIn(t.cart.feeByDistance, { fees }),
  )
  await expect(sumLine(form, t.cart.totalBeforeDelivery)).toContainText(
    price(60),
  )

  const message = (await send(form, context)).searchParams.get('text')
  expect(message).toContain(
    `${t.order.message.deliveryFee} ${fillIn(t.order.message.feeToConfirm, { fees })}`,
  )
  expect(message).toContain(
    `${t.order.message.method} ${t.order.message.delivery}`,
  )
})

test('a bar shows what is still missing for free delivery, and from 200 SAR delivery is free', async ({
  page,
}) => {
  const form = await openOrder(page, 60)
  await expect(
    form.getByText(fillIn(t.cart.untilFree, { missing: price(140) })),
  ).toBeVisible()
  const bar = form.getByRole('progressbar', {
    name: t.cart.freeDeliveryProgress,
  })
  await expect(bar).toHaveAttribute('aria-valuenow', '60')
  await expect(bar).toHaveAttribute('aria-valuemax', String(delivery.freeFrom))

  // The same address again would not reload the page, so it reloads with the new cart.
  await fillCart(page, [{ product, quantity: 200 / product.price }])
  await page.reload()
  await expect(form.getByText(t.cart.freeDelivery)).toBeVisible()
  await expect(sumLine(form, t.cart.deliveryFee)).toContainText(
    t.order.message.freeDelivery,
  )
  await expect(sumLine(form, t.cart.total)).toContainText(price(200))
})

test('the bar and the minimum only show for delivery', async ({ page }) => {
  await fillCart(page, [{ product, quantity: 1 }])
  await chooseBranch(page, 'pickup', branch.id)
  await openSite(page, 'ar', './#/cart')
  const form = page.getByRole('form', { name: t.order.title })
  await expect(radio(form, 'pickup')).toBeChecked()
  await expect(form.getByRole('progressbar')).toHaveCount(0)
  await expect(sendButton(form)).toBeEnabled()
})

for (const [km, fee, name] of [
  [2, 5, 'near'],
  [4, 10, 'farther'],
]) {
  test.describe(`with a location ${name} from the branch`, () => {
    const place = kmNorthOf(branch, km)
    test.use({ geolocation: place, permissions: ['geolocation'] })

    test(`the fee is ${fee} SAR, and the message has it, the new total and the map link`, async ({
      page,
      context,
    }) => {
      // Everything the page sends while the location is used: it must never leave the page.
      const requests = []
      context.on('request', (request) => requests.push(request))

      const form = await openOrder(page, 60)
      await locationButton(form).click()
      await expect(
        form.getByText(
          fillIn(d.fee, { distance: km, fee: price(fee), time: timeAt(km) }),
        ),
      ).toBeVisible()
      await expect(form.getByText(d.located)).toBeVisible()
      await expect(sumLine(form, t.cart.deliveryFee)).toContainText(price(fee))
      await expect(sumLine(form, t.cart.total)).toContainText(price(60 + fee))

      const coordinates = place.latitude.toFixed(4)
      expect(
        requests.filter((request) =>
          `${request.url()} ${request.postData() ?? ''}`.includes(coordinates),
        ),
      ).toEqual([])
      expect(
        await page.evaluate(() =>
          JSON.stringify([{ ...localStorage }, { ...sessionStorage }]),
        ),
      ).not.toContain(coordinates)

      const message = (await send(form, context)).searchParams.get('text')
      expect(message).toContain(`${t.order.message.deliveryFee} ${price(fee)}`)
      expect(message).toContain(
        `${t.order.message.totalWithDelivery} ${price(60 + fee)}`,
      )
      expect(message).toContain(
        `${t.order.message.location} ${getLocationUrl(place)}`,
      )
    })
  })
}

test.describe('with a location near the branch', () => {
  test.use({ geolocation: kmNorthOf(branch, 1), permissions: ['geolocation'] })

  test('the location can be removed again, and is not sent for a pickup', async ({
    page,
    context,
  }) => {
    const form = await openOrder(page, 60)
    await locationButton(form).click()
    await expect(form.getByText(d.located)).toBeVisible()
    await form.getByRole('button', { name: d.forgetLocation }).click()
    await expect(locationButton(form)).toBeVisible()

    await locationButton(form).click()
    await radio(form, 'pickup').check()
    const message = (await send(form, context)).searchParams.get('text')
    expect(message).not.toContain(t.order.message.location)
    expect(message).toContain(t.order.message.pickup)
  })
})

test.describe('with a location near another branch', () => {
  test.use({
    geolocation: kmNorthOf(otherBranch, 1),
    permissions: ['geolocation'],
  })

  test('the cart says it is too far, suggests the nearest branch that delivers, and switches to it', async ({
    page,
  }) => {
    const form = await openOrder(page, 60)
    await locationButton(form).click()
    const outside = form.getByText(
      new RegExp(`خارج نطاق التوصيل \\(${getMaxKm(delivery)} كم\\)`),
    )
    await expect(outside).toBeVisible()
    await expect(
      form.getByText(fillIn(d.nearest, { branch: branchLabel(otherBranch) })),
    ).toBeVisible()
    await expect(sendButton(form)).toBeDisabled()
    await expect(form.getByText(t.order.outsideAreaHint)).toBeVisible()

    await form
      .getByRole('button', {
        name: fillIn(d.chooseBranch, { branch: branchLabel(otherBranch) }),
      })
      .click()
    await expect(form).toContainText(branchLabel(otherBranch))
    await expect(outside).toHaveCount(0)
    await expect(
      form.getByText(
        fillIn(d.fee, { distance: 1, fee: price(5), time: timeAt(1) }),
      ),
    ).toBeVisible()
    await expect(sendButton(form)).toBeEnabled()
  })
})

test.describe('with a location far from every branch', () => {
  test.use({
    // Riyadh.
    geolocation: { latitude: 24.7136, longitude: 46.6753 },
    permissions: ['geolocation'],
  })

  test('the cart says no branch delivers there, and offers pickup', async ({
    page,
  }) => {
    const form = await openOrder(page, 60)
    await locationButton(form).click()
    await expect(form.getByText(d.noneNearby)).toBeVisible()
    await expect(sendButton(form)).toBeDisabled()

    await form.getByRole('button', { name: d.choosePickup }).last().click()
    await expect(radio(form, 'pickup')).toBeChecked()
    await expect(sendButton(form)).toBeEnabled()
  })
})

test('when the location is refused, the order can go on without it', async ({
  page,
}) => {
  // No permission is given, so the browser refuses.
  const form = await openOrder(page, 60)
  await locationButton(form).click()
  await expect(form.getByText(d.locationFailed)).toBeVisible()
  await expect(sendButton(form)).toBeEnabled()
})

for (const theme of ['light', 'dark']) {
  test.describe(`${theme} mode`, () => {
    test.use({ colorScheme: theme })

    test('the cart page fits at 360px, passes AA contrast, and its delivery buttons are 44px', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 800 })
      const form = await openOrder(page, 60)
      await expect
        .poll(() =>
          form.evaluate(
            (element) => element.getAnimations({ subtree: true }).length,
          ),
        )
        .toBe(0)
      expect(await findLowContrastText(page)).toEqual([])
      const box = await locationButton(form).boundingBox()
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <=
            document.documentElement.clientWidth,
        ),
      ).toBe(true)
      await form
        .getByRole('progressbar')
        .evaluate((bar) => bar.scrollIntoView({ block: 'start' }))
      await page.screenshot({ path: `screenshots/cart-ar-360-${theme}.png` })
    })
  })
}
