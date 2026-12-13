// "طلباتي" (#/orders): the orders sent from this device, kept in localStorage (no login), with
// their live status, the tracking link and a copy button for the number; and the copy button and
// the way back to it on the confirmation. Against the in-memory backend (mock.js).
import { fillIn } from '../src/lib/text.js'
import {
  chooseBranch,
  fillCart,
  openSite,
  products,
  store,
  texts,
} from './helpers.js'
import { expect, test } from './test.js'

const t = texts.ar
const mahamid = store.branches.find((branch) => branch.id === 'al-mahamid')
const TOKEN = 'cd'.repeat(32)

async function noSidewaysScroll(page) {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth,
  )
}

// Sends a pickup order from Al Mahamid and gives its number (from the WhatsApp message).
async function sendOrder(page, context) {
  await context.route('https://wa.me/**', (route) =>
    route.fulfill({ body: 'WhatsApp' }),
  )
  const [product] = products
  await chooseBranch(page, 'pickup', mahamid.id)
  await fillCart(page, [{ product, quantity: 3 }])
  const errors = await openSite(page, 'ar', './#/cart')
  const form = page.getByRole('form', { name: t.order.title })
  await form.getByLabel(t.order.name, { exact: true }).fill('ريم')
  await form.getByLabel(t.order.phone, { exact: true }).fill('0551112233')
  await form.getByRole('radio', { name: t.payment.card }).check()
  const whatsAppPage = context.waitForEvent('page')
  await form.getByRole('button', { name: t.order.send }).click()
  const popup = await whatsAppPage
  await popup.waitForURL(/wa\.me/)
  const message = new URL(popup.url()).searchParams.get('text')
  await popup.close()
  const number = message.match(/#\/track\/([A-Z0-9-]+)\?k=/)[1]
  return { number, errors }
}

// Changes an order's status in the store the mock backends share (as the panel would).
function setStatus(page, number, status) {
  return page.evaluate(
    ([orderNumber, next]) => {
      const key = 'bayariq-mock-orders'
      const orders = JSON.parse(localStorage.getItem(key))
      const now = new Date().toISOString()
      localStorage.setItem(
        key,
        JSON.stringify(
          orders.map((order) =>
            order.number === orderNumber
              ? {
                  ...order,
                  status: next,
                  updatedAt: now,
                  history: [
                    ...order.history,
                    {
                      fromStatus: order.status,
                      toStatus: next,
                      reason: null,
                      changedBy: null,
                      changedAt: now,
                    },
                  ],
                }
              : order,
          ),
        ),
      )
    },
    [number, status],
  )
}

test.describe('at 360 px', () => {
  test.use({ viewport: { width: 360, height: 740 } })

  test('the confirmation copies the number and leads to “طلباتي”, which keeps the order with its live status; a screenshot', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    const { number, errors } = await sendOrder(page, context)

    // The confirmation: the number with its copy button, and the way back through «طلباتي».
    const copy = page.getByRole('button', {
      name: fillIn(t.copyNumber.label, { number }),
    })
    await copy.click()
    await expect(copy).toContainText(t.copyNumber.copied)
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      number,
    )
    await page
      .getByRole('link', { name: t.order.confirmation.myOrdersLink })
      .click()

    // "طلباتي": the order, its status now, the branch, the total and the tracking link.
    await expect(
      page.getByRole('heading', { name: t.myOrders.title, level: 1 }),
    ).toBeVisible()
    const card = page.getByRole('article', { name: new RegExp(number) })
    await expect(card).toContainText(t.myOrders.status.new)
    await expect(card).toContainText(t.myOrders.pickup)
    await expect(card).toContainText(mahamid.district_ar)
    const saved = await page.evaluate(() =>
      JSON.parse(localStorage.getItem('bayariq-my-orders')),
    )
    expect(saved).toHaveLength(1)
    expect(Object.keys(saved[0]).sort()).toEqual([
      'branchId',
      'mode',
      'number',
      'placedAt',
      'token',
      'total',
    ])

    // The branch moves the order on: the card follows by itself.
    await setStatus(page, number, 'ready_for_pickup')
    await expect(card).toContainText(t.myOrders.status.ready_for_pickup)
    expect(await noSidewaysScroll(page)).toBe(true)
    await page
      .locator('main')
      .screenshot({ path: 'screenshots/my-orders-ar-360.png' })

    // Its tracking link opens the tracking page of that order.
    await card
      .getByRole('link', { name: fillIn(t.myOrders.trackLabel, { number }) })
      .click()
    await expect(
      page.getByRole('heading', { name: t.track.title }),
    ).toBeVisible()
    await expect(page.locator('main')).toContainText(number)

    // On a phone, the menu (the categories panel of the bottom bar) leads there too.
    await page.goto('./#/')
    await page
      .getByRole('navigation', { name: t.bottomNav.label })
      .getByRole('button', { name: t.bottomNav.categories })
      .click()
    await page
      .getByRole('dialog', { name: t.categories.title })
      .getByRole('link', { name: new RegExp(t.myOrders.title) })
      .click()
    await expect(
      page.getByRole('article', { name: new RegExp(number) }),
    ).toContainText(t.myOrders.status.ready_for_pickup)
    expect(errors).toEqual([])
  })

  test('only well-formed orders of the last 30 days are listed, and an empty list says what to do', async ({
    page,
  }) => {
    const day = 24 * 60 * 60 * 1000
    const entry = (number, ageDays, changes = {}) => ({
      number,
      token: TOKEN,
      branchId: mahamid.id,
      mode: 'delivery',
      total: 45,
      placedAt: new Date(Date.now() - ageDays * day).toISOString(),
      ...changes,
    })
    await page.addInitScript(
      (value) => {
        if (!sessionStorage.getItem('seeded')) {
          localStorage.setItem('bayariq-my-orders', value)
          sessionStorage.setItem('seeded', '1')
        }
      },
      JSON.stringify([
        entry('MH-1101', 2),
        entry('MH-1102', 31),
        entry('MH-1103', 1, { token: 'not-a-token' }),
      ]),
    )
    const errors = await openSite(page, 'ar', './#/orders')
    await expect(page.getByRole('article')).toHaveCount(1)
    // The mock has no such order: the card says it cannot be tracked any more.
    await expect(page.getByRole('article', { name: /MH-1101/ })).toContainText(
      t.myOrders.notFound,
    )

    await page.evaluate(() => localStorage.removeItem('bayariq-my-orders'))
    await page.reload()
    await expect(page.getByText(t.myOrders.empty)).toBeVisible()
    await expect(
      page.getByRole('link', { name: t.myOrders.shop }),
    ).toBeVisible()
    expect(errors).toEqual([])
  })
})

test('in English at 1280 px the header has “My orders”', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  const errors = await openSite(page, 'en', './')
  await page
    .getByRole('banner')
    .getByRole('link', { name: texts.en.myOrders.title })
    .click()
  await expect(
    page.getByRole('heading', { name: texts.en.myOrders.title, level: 1 }),
  ).toBeVisible()
  await expect(page.getByText(texts.en.myOrders.empty)).toBeVisible()
  expect(await noSidewaysScroll(page)).toBe(true)
  expect(errors).toEqual([])
})
