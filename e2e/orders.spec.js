// Saving orders (Stage B of docs/admin-plan.md): the mobile number, the hidden honeypot field, and
// "Send order", which saves the order first and then opens WhatsApp with its number. These run
// against the in-memory backend (src/lib/backend/mock.js), which a test can make answer
// "offline", slowly, or with a refusal through localStorage ("bayariq-mock-backend").
import { formatOrderNumber } from '../src/lib/orderNumber.js'
import { fillIn } from '../src/lib/text.js'
import {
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
const [first] = products
const branch = store.branches.find((item) => item.id === 'al-mahamid')

function orderForm(page, language = 'ar') {
  return page.getByRole('form', { name: texts[language].order.title })
}

// The mock's answer for this test, saved before the page loads.
function mockBackend(page, behaviour) {
  return page.addInitScript(
    (value) => localStorage.setItem('bayariq-mock-backend', value),
    behaviour,
  )
}

// A pickup order of one product from Al Mahamid, with the cart page open and wa.me answered
// locally, so no test ever leaves the machine.
async function openCart(page, context, language = 'ar') {
  await context.route('https://wa.me/**', (route) =>
    route.fulfill({ body: 'WhatsApp' }),
  )
  await chooseBranch(page, 'pickup', branch.id)
  await fillCart(page, [{ product: first, quantity: 2 }])
  const errors = await openSite(page, language, './#/cart')
  return { form: orderForm(page, language), errors }
}

async function fillDetails(form, phone = '0551234567', language = 'ar') {
  const text = texts[language]
  await form.getByLabel(text.order.name, { exact: true }).fill('أحمد')
  await form.getByLabel(text.order.phone, { exact: true }).fill(phone)
  await form.getByRole('radio', { name: text.payment.card }).check()
}

// Sends the order and gives the text of the WhatsApp message it opened.
async function sendAndReadMessage(page, context, language = 'ar') {
  const whatsAppPage = context.waitForEvent('page')
  await orderForm(page, language)
    .getByRole('button', { name: texts[language].order.send })
    .click()
  const popup = await whatsAppPage
  await popup.waitForURL(/wa\.me/)
  return new URL(popup.url()).searchParams.get('text')
}

test('the mobile number is required and must be a Saudi mobile; Arabic digits count', async ({
  page,
  context,
}) => {
  const { form } = await openCart(page, context)
  const phone = form.getByLabel(t.order.phone, { exact: true })
  await expect(phone).toHaveAttribute('type', 'tel')
  await expect(phone).toHaveAttribute('autocomplete', 'tel')
  await expect(phone).toHaveAccessibleDescription(t.order.phoneHint)
  await fillDetails(form, '')
  const send = form.getByRole('button', { name: t.order.send })
  await send.click()
  expect(await phone.evaluate((input) => input.validity.valueMissing)).toBe(
    true,
  )

  // A wrong number: the browser shows our sentence, and nothing opens.
  await phone.fill('12345')
  await send.click()
  expect(await phone.evaluate((input) => input.validationMessage)).toBe(
    t.order.phoneInvalid,
  )
  expect(context.pages()).toHaveLength(1)

  // Typed with Arabic digits: accepted, and the message carries it as typed.
  await phone.fill('٠٥٥١٢٣٤٥٦٧')
  const message = await sendAndReadMessage(page, context)
  expect(message.split('\n')).toContain(`${t.order.message.phone} ٠٥٥١٢٣٤٥٦٧`)
})

for (const language of ['ar', 'en']) {
  test(`a saved order: WhatsApp gets its number, the cart empties and the page confirms it (${language})`, async ({
    page,
    context,
  }) => {
    const text = texts[language]
    const { form, errors } = await openCart(page, context, language)
    await fillDetails(form, '0551234567', language)
    const message = await sendAndReadMessage(page, context, language)

    const number = formatOrderNumber(branch.orderCode, 1001)
    const lines = message.split('\n')
    expect(lines[1]).toBe(`${text.order.message.orderNumber} ${number}`)
    expect(lines).toContain(`${text.order.message.phone} 0551234567`)

    // The confirmation: its number, the branch, and WhatsApp again if needed.
    const confirmation = page.getByRole('region', {
      name: text.order.confirmation.title,
    })
    await expect(confirmation).toContainText(number)
    await expect(confirmation).toContainText(
      fillIn(text.order.confirmation.saved, {
        branch: branchLabel(branch, language),
      }),
    )
    await expect(
      page.getByRole('heading', { name: text.order.confirmation.title }),
    ).toBeFocused()
    const again = confirmation.getByRole('link', {
      name: text.order.confirmation.openWhatsApp,
    })
    expect(
      new URL(await again.getAttribute('href')).searchParams.get('text'),
    ).toBe(message)

    // The cart is empty, and the order can be ordered again from the home page.
    await confirmation
      .getByRole('link', { name: text.order.confirmation.continue })
      .click()
    await expect(
      page.getByRole('region', { name: text.reorder.title }),
    ).toBeVisible()
    await page.goto('./#/cart')
    await expect(page.getByText(text.cart.empty)).toBeVisible()
    expect(errors).toEqual([])
  })
}

test('while the order is saved, the button says so and cannot be pressed twice', async ({
  page,
  context,
}) => {
  await mockBackend(page, 'slow')
  const { form } = await openCart(page, context)
  await fillDetails(form)
  const whatsAppPage = context.waitForEvent('page')
  await form.getByRole('button', { name: t.order.send }).click()
  const sending = form.getByRole('button', { name: t.order.sending })
  await expect(sending).toBeDisabled()
  await (await whatsAppPage).waitForURL(/wa\.me/)
  await expect(
    page.getByRole('heading', { name: t.order.confirmation.title }),
  ).toBeVisible()
})

test('when the database does not answer, the WhatsApp order still goes out, without a number', async ({
  page,
  context,
}) => {
  await mockBackend(page, 'offline')
  const { form } = await openCart(page, context)
  await fillDetails(form)
  const message = await sendAndReadMessage(page, context)
  expect(message).not.toContain(t.order.message.orderNumber)
  expect(message).toContain(first.name)

  const confirmation = page.getByRole('region', {
    name: t.order.confirmation.readyTitle,
  })
  await expect(confirmation).toContainText(
    fillIn(t.order.confirmation.ready, { branch: branchLabel(branch) }),
  )
  await expect(confirmation).not.toContainText(t.order.confirmation.number)
})

test('when the database refuses, the customer sees why, nothing opens, and the cart stays', async ({
  page,
  context,
}) => {
  await mockBackend(page, 'refuse:item_not_available')
  const { form } = await openCart(page, context)
  await fillDetails(form)
  await form.getByRole('button', { name: t.order.send }).click()

  await expect(form.getByRole('alert')).toHaveText(
    t.order.errors.item_not_available,
  )
  // The window opened for WhatsApp during the tap is closed again.
  await expect.poll(() => context.pages().length).toBe(1)
  await expect(
    page.getByRole('region', { name: t.cart.items }).getByRole('link', {
      name: first.name,
    }),
  ).toBeVisible()
  // A code the site has no sentence for gets the general one.
  await page.evaluate(() =>
    localStorage.setItem('bayariq-mock-backend', 'refuse:something_new'),
  )
  await form.getByRole('button', { name: t.order.send }).click()
  await expect(form.getByRole('alert')).toHaveText(t.order.errors.unknown)
})

test('the honeypot field is hidden from people, screen readers and the Tab key; a robot that fills it is refused', async ({
  page,
  context,
}) => {
  const { form } = await openCart(page, context)
  const honeypot = page.locator('#order-website')
  await expect(honeypot).toHaveAttribute('tabindex', '-1')
  // Roles only include what screen readers reach: aria-hidden takes it out.
  await expect(
    form.getByRole('textbox', { name: t.order.honeypot }),
  ).toHaveCount(0)
  // Its box (sr-only) is 1px and cuts off everything inside it.
  const box = await honeypot.locator('..').boundingBox()
  expect(box.width * box.height).toBeLessThanOrEqual(1)

  await fillDetails(form)
  await honeypot.fill('https://spam.example')
  await form.getByRole('button', { name: t.order.send }).click()
  await expect(form.getByRole('alert')).toHaveText(t.order.errors.order_refused)
})

test('at 360px the confirmation fits without sideways scrolling', async ({
  page,
  context,
}) => {
  await page.setViewportSize({ width: 360, height: 740 })
  const { form } = await openCart(page, context)
  await fillDetails(form)
  await sendAndReadMessage(page, context)
  await expect(
    page.getByRole('heading', { name: t.order.confirmation.title }),
  ).toBeVisible()
  const overflows = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  )
  expect(overflows).toBe(false)
  await page.screenshot({ path: 'screenshots/order-confirmation-ar-360.png' })
})
