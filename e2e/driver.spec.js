// The delivery drivers' screen (driver.html), the customer's tracking page (#/track/<number>?k=…)
// and the payments of delivered orders in the panel. These run against the in-memory backends
// (driverMock.js, mock.js, adminMock.js), which share their orders, staff and payments through
// localStorage like the real screens share the database. All at 360 px, a driver's phone.
import { readFileSync } from 'node:fs'
import { MOCK_ACCOUNTS } from '../src/lib/backend/mockAccounts.js'
import { formatOrderNumber } from '../src/lib/orderNumber.js'
import { formatPrice } from '../src/lib/price.js'
import { fillIn } from '../src/lib/text.js'
import {
  chooseBranch,
  fillCart,
  openSite,
  products,
  store,
  texts,
} from './helpers.js'
import { admin, openPanel, signIn as panelSignIn } from './panelHelpers.js'
import { expect, test } from './test.js'

const readDriverTexts = (language) =>
  JSON.parse(
    readFileSync(
      new URL(`../src/i18n/driver.${language}.json`, import.meta.url),
      'utf8',
    ),
  )
const d = readDriverTexts('ar')
const t = texts.ar
const a = admin.ar
const [owner, manager, driver] = MOCK_ACCOUNTS
const mahamid = store.branches.find((branch) => branch.id === 'al-mahamid')
const kilo14 = store.branches.find((branch) => branch.id === 'kilo-14')
const CUSTOMER = { name: 'سارة الزبونة', phone: '0551234567' }
const TOKEN = 'ab'.repeat(32)
const money = (amount) => formatPrice(amount, t.currency)

test.use({ viewport: { width: 360, height: 740 } })

// A delivery order as the backends keep it, given to the Al Mahamid driver.
function makeOrder(branch, sequence, changes = {}) {
  const createdAt = new Date(Date.now() - 20 * 60 * 1000).toISOString()
  return {
    id: `order-${branch.id}-${sequence}`,
    number: formatOrderNumber(branch.orderCode, sequence),
    trackingToken: TOKEN,
    driverId: driver.id,
    branchId: branch.id,
    mode: 'delivery',
    status: 'out_for_delivery',
    cancelReason: null,
    customerName: CUSTOMER.name,
    customerPhone: '966551234567',
    district: 'الصفا',
    preferredTime: null,
    notes: 'الدور الثاني',
    extraItems: null,
    payment: 'cash',
    changeNote: 100,
    locationUrl: 'https://www.google.com/maps?q=21.5,39.2',
    distanceKm: 2,
    subtotal: 40,
    deliveryFee: 5,
    total: 45,
    language: 'ar',
    createdAt,
    updatedAt: createdAt,
    items: [
      {
        posCode: products[0].id,
        name: products[0].name,
        unit: products[0].unit,
        quantity: 2,
        unitPrice: 20,
        lineTotal: 40,
        pickupOnly: false,
      },
    ],
    history: [
      {
        fromStatus: null,
        toStatus: 'new',
        reason: null,
        changedBy: null,
        changedAt: createdAt,
      },
    ],
    ...changes,
  }
}

// Saves orders (and payments) before the page loads, only once, so a reload keeps the changes.
function seed(page, orders, payments = null) {
  return page.addInitScript(
    ([ordersJson, paymentsJson]) => {
      if (!localStorage.getItem('bayariq-mock-orders')) {
        localStorage.setItem('bayariq-mock-orders', ordersJson)
        if (paymentsJson) {
          localStorage.setItem('bayariq-mock-payments', paymentsJson)
        }
      }
    },
    [JSON.stringify(orders), payments && JSON.stringify(payments)],
  )
}

// Opens driver.html and collects console errors.
async function openDriver(page, language = 'ar') {
  const errors = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(
    (value) => localStorage.setItem('bayariq-language', value),
    language,
  )
  await page.goto('./driver.html')
  return errors
}

async function fillLogin(page, account) {
  await page.getByLabel(d.login.email).fill(account.email)
  await page
    .getByLabel(d.login.password, { exact: true })
    .fill(account.password)
  await page.getByRole('button', { name: d.login.submit, exact: true }).click()
}

async function driverSignIn(page) {
  await fillLogin(page, driver)
  await expect(page.getByRole('heading', { name: d.today.title })).toBeVisible()
}

function orderCard(page, number) {
  return page.getByRole('article', {
    name: fillIn(d.card.title, { number }),
  })
}

function action(page, name, number) {
  return page.getByRole('button', {
    name: fillIn(d.actions.label, { action: d.actions[name], number }),
  })
}

// Turns the test driver on or off in the staff list the mocks share (as the Team screen does).
function setDriverActive(page, active) {
  const people = MOCK_ACCOUNTS.map((account) => ({
    userId: account.id,
    email: account.email,
    password: account.password,
    name: account.staff.displayName,
    role: account.staff.role,
    branchId: account.staff.branchId,
    active: true,
    signedIn: true,
    deletedAt: null,
  }))
  return page.evaluate(
    ([id, on, defaults]) => {
      const key = 'bayariq-mock-staff'
      const list = JSON.parse(localStorage.getItem(key) ?? 'null') ?? defaults
      localStorage.setItem(
        key,
        JSON.stringify(
          list.map((row) => (row.userId === id ? { ...row, active: on } : row)),
        ),
      )
    },
    [driver.id, active, people],
  )
}

async function noSidewaysScroll(page) {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth,
  )
}

test('a delivery order from the shop reaches the driver; picked up and delivered, the customer follows it on the tracking page', async ({
  page,
  context,
}) => {
  // The shop: a delivery order from Al Mahamid, paid by card.
  await context.route('https://wa.me/**', (route) =>
    route.fulfill({ body: 'WhatsApp' }),
  )
  const [product] = products
  const quantity = Math.ceil(30 / product.price)
  await chooseBranch(page, 'delivery', mahamid.id)
  await fillCart(page, [{ product, quantity }])
  const shopErrors = await openSite(page, 'ar', './#/cart')
  const form = page.getByRole('form', { name: t.order.title })
  await form.getByLabel(t.order.name, { exact: true }).fill(CUSTOMER.name)
  await form.getByLabel(t.order.phone, { exact: true }).fill(CUSTOMER.phone)
  await form.getByLabel(t.order.district, { exact: true }).fill('الصفا')
  await form.getByRole('radio', { name: t.payment.card }).check()
  const whatsAppPage = context.waitForEvent('page')
  await form.getByRole('button', { name: t.order.send }).click()
  const popup = await whatsAppPage
  await popup.waitForURL(/wa\.me/)
  const message = new URL(popup.url()).searchParams.get('text')
  await popup.close()

  // The WhatsApp message ends with the tracking link: the number and a long random key.
  const link = message.match(/#\/track\/([A-Z0-9-]+)\?k=([0-9a-f]{64})$/)
  expect(link, message).not.toBeNull()
  const number = link[1]
  expect(message).toContain(`${t.order.message.track} `)
  await expect(
    page.getByRole('link', { name: t.order.confirmation.myOrdersLink }),
  ).toBeVisible()

  // The driver's screen, in another tab: the order is there, with the customer and the buttons.
  const driverPage = await context.newPage()
  const driverErrors = await openDriver(driverPage)
  await driverSignIn(driverPage)
  const card = orderCard(driverPage, number)
  await expect(card).toContainText(CUSTOMER.name)
  await expect(card).toContainText(d.card.card)
  await expect(card).toContainText(d.status.new)
  await expect(
    card.getByRole('link', {
      name: fillIn(d.actions.label, { action: d.actions.call, number }),
    }),
  ).toHaveAttribute('href', 'tel:966551234567')
  // No location shared: the card says to call instead of a map button.
  await expect(card).toContainText(d.card.noLocation)
  await expect(
    driverPage.getByRole('heading', { name: fillIn(d.current, { count: 1 }) }),
  ).toBeVisible()

  await action(driverPage, 'pickUp', number).click()
  await expect(
    driverPage.getByText(fillIn(d.done.pickUp, { number })),
  ).toBeVisible()
  await expect(card).toContainText(d.status.out_for_delivery)
  await expect(action(driverPage, 'deliver', number)).toBeVisible()
  await expect(action(driverPage, 'fail', number)).toBeVisible()
  expect(await noSidewaysScroll(driverPage)).toBe(true)
  await driverPage.screenshot({
    path: 'screenshots/driver-ar-360.png',
    fullPage: true,
  })

  // The customer opens the tracking page from the confirmation: on the way, nothing personal.
  await page.getByRole('link', { name: t.order.confirmation.track }).click()
  await expect(
    page.getByRole('heading', { name: t.track.title, level: 1 }),
  ).toBeVisible()
  await expect(page.getByText(number, { exact: true })).toBeVisible()
  const current = page.locator('[aria-current="step"]')
  await expect(current).toContainText(t.track.steps.out_for_delivery)
  const shopText = await page.locator('main').innerText()
  expect(shopText).not.toContain(CUSTOMER.name)
  expect(shopText).not.toContain('551234567')
  expect(shopText).not.toContain(product.name)
  expect(await noSidewaysScroll(page)).toBe(true)
  await page
    .locator('main')
    .screenshot({ path: 'screenshots/track-ar-360.png' })

  // Delivered: the method starts as the order's (card) and can change; the amount is the total.
  await action(driverPage, 'deliver', number).click()
  const deliverForm = card.locator('form')
  await expect(card.getByRole('radio', { name: d.today.card })).toBeChecked()
  const amount = card.getByLabel(d.deliver.amount)
  const total = Number(await amount.inputValue())
  expect(total).toBeGreaterThanOrEqual(30)
  await card.getByRole('radio', { name: d.today.cash }).check()
  await amount.fill('')
  await card.getByRole('button', { name: d.deliver.confirm }).click()
  await expect(card.getByRole('alert')).toContainText(d.errors.invalid_amount)
  await amount.fill(String(total))
  await card.getByRole('button', { name: d.deliver.confirm }).click()
  await expect(
    driverPage.getByText(fillIn(d.done.deliver, { number })),
  ).toBeVisible()
  await expect(deliverForm).toHaveCount(0)

  // Today's summary counts it as cash; the finished card no longer has the customer.
  const today = driverPage.getByRole('region', { name: d.today.title })
  await expect(today).toContainText(money(total))
  await expect(
    driverPage.getByRole('heading', { name: fillIn(d.finished, { count: 1 }) }),
  ).toBeVisible()
  await expect(card).toContainText(
    fillIn(d.card.paid, { method: d.today.cash, amount: money(total) }),
  )
  await expect(card).not.toContainText(CUSTOMER.name)
  await expect(card.getByRole('link')).toHaveCount(0)
  await expect(card.getByRole('button')).toHaveCount(0)
  await expect(driverPage.getByText(d.emptyTitle)).toBeVisible()

  // The tracking page follows by itself and stops at "delivered".
  await expect(page.getByText(t.track.steps.delivered)).toBeVisible()
  await expect(page.locator('[aria-current="step"]')).toHaveCount(0)
  await expect(page.getByText(t.track.live)).toHaveCount(0)

  expect(shopErrors).toEqual([])
  expect(driverErrors).toEqual([])
})

test('a driver sees only the orders given to them, and "could not deliver" needs a reason and goes back to the manager', async ({
  page,
  context,
}) => {
  const mine = makeOrder(mahamid, 1001)
  const notGiven = makeOrder(mahamid, 1002, { driverId: null, status: 'new' })
  const otherBranch = makeOrder(kilo14, 1001, { driverId: 'someone-else' })
  const pickup = makeOrder(mahamid, 1003, { mode: 'pickup', status: 'new' })
  await seed(page, [mine, notGiven, otherBranch, pickup])
  const errors = await openDriver(page)
  await driverSignIn(page)
  await expect(orderCard(page, mine.number)).toBeVisible()
  for (const order of [notGiven, otherBranch, pickup]) {
    await expect(orderCard(page, order.number)).toHaveCount(0)
  }
  const card = orderCard(page, mine.number)
  // Cash with change from 100 for 45: the driver brings 55.
  await expect(card).toContainText(
    fillIn(d.card.changeDue, { amount: money(55) }),
  )
  await expect(
    card.getByRole('link', {
      name: fillIn(d.actions.label, {
        action: d.actions.map,
        number: mine.number,
      }),
    }),
  ).toHaveAttribute('href', mine.locationUrl)

  await action(page, 'fail', mine.number).click()
  await card.getByRole('radio', { name: d.fail.reasons.other }).check()
  await card.getByRole('button', { name: d.fail.confirm }).click()
  await expect(card.getByRole('alert')).toContainText(d.errors.reason_required)
  await card.getByLabel(d.fail.note).fill('البوابة مغلقة')
  await card.getByRole('button', { name: d.fail.confirm }).click()
  await expect(
    page.getByText(fillIn(d.done.fail, { number: mine.number })),
  ).toBeVisible()
  await expect(card).toContainText(d.status.delivery_failed)
  await expect(card).not.toContainText(CUSTOMER.name)

  // The manager sees it come back, with the reason, and returns it to preparing.
  const panel = await context.newPage()
  const panelErrors = await openPanel(panel)
  await panelSignIn(panel, manager)
  // On a phone the order's card is one button named by everything on it.
  await panel
    .locator('main')
    .getByRole('button')
    .filter({ hasText: mine.number })
    .click()
  const details = panel.getByRole('dialog', {
    name: fillIn(a.details.title, { number: mine.number }),
  })
  await expect(details).toContainText(
    fillIn(a.details.failed, { reason: 'البوابة مغلقة' }),
  )
  await expect(details).toContainText(driver.staff.displayName)
  await details.getByRole('button', { name: a.actions.backToPreparing }).click()

  // The driver gets it again, to pick up.
  await expect(action(page, 'pickUp', mine.number)).toBeVisible()
  await expect(orderCard(page, mine.number)).toContainText(CUSTOMER.name)
  expect(errors).toEqual([])
  expect(panelErrors).toEqual([])
})

test('the manager sees the day’s payments and takes the driver’s cash; a screenshot at 360 px', async ({
  page,
}) => {
  const now = new Date().toISOString()
  const delivered = makeOrder(mahamid, 1004, {
    status: 'delivered',
    updatedAt: now,
  })
  const byCard = makeOrder(mahamid, 1005, {
    status: 'delivered',
    payment: 'card',
    updatedAt: now,
  })
  const payment = (order, method, amount) => ({
    orderId: order.id,
    orderNumber: order.number,
    branchId: mahamid.id,
    method,
    amount,
    driverId: driver.id,
    recordedBy: driver.id,
    recordedAt: now,
    handedOverAt: null,
    handedOverBy: null,
  })
  await seed(
    page,
    [delivered, byCard],
    [payment(delivered, 'cash', 45), payment(byCard, 'card', 60)],
  )
  const errors = await openPanel(page)
  await panelSignIn(page, manager)
  // Its own card at the top of the Orders screen: the day's money shows without opening anything.
  const summary = page.getByRole('region', { name: a.payments.title })
  await expect(summary).toBeVisible()
  const ordersHeading = page.getByRole('heading', { name: a.orders.title })
  expect((await summary.boundingBox()).y).toBeLessThan(
    (await page.getByRole('group', { name: a.orders.quick }).boundingBox()).y,
  )
  await expect(ordersHeading).toBeVisible()
  await expect(summary).toContainText(money(45))
  await expect(summary).toContainText(money(60))
  await expect(summary).toContainText(
    fillIn(a.payments.waitingWith, {
      name: driver.staff.displayName,
      amount: money(45),
    }),
  )
  expect(await noSidewaysScroll(page)).toBe(true)
  await summary.screenshot({ path: 'screenshots/payments-ar-360.png' })
  await page.screenshot({ path: 'screenshots/orders-ar-360.png' })

  await summary
    .getByRole('button', {
      name: fillIn(a.payments.handOverLabel, {
        name: driver.staff.displayName,
      }),
    })
    .click()
  await summary.getByRole('button', { name: a.payments.handOverYes }).click()
  await expect(summary).toContainText(
    fillIn(a.payments.handedOver, {
      amount: money(45),
      name: driver.staff.displayName,
    }),
  )
  await expect(summary).toContainText(a.payments.nothingWaiting)
  // The details: each branch's numbers, the driver's cash of the day and the hand-over.
  await summary.getByText(a.payments.details).click()
  await expect(summary).toContainText(
    fillIn(a.payments.cashOfDay, {
      name: driver.staff.displayName,
      amount: money(45),
    }),
  )
  await expect(summary.getByText(a.payments.handovers)).toBeVisible()
  expect(errors).toEqual([])
})

test('the tracking page needs the order’s own key, and never shows personal details', async ({
  page,
}) => {
  const order = makeOrder(mahamid, 1006, { status: 'preparing' })
  await seed(page, [order])
  const errors = await openSite(
    page,
    'ar',
    `./#/track/${order.number}?k=${'cd'.repeat(32)}`,
  )
  await expect(page.getByText(t.track.notFound)).toBeVisible()
  await expect(page.getByText(order.number, { exact: true })).toHaveCount(0)

  await page.goto(`./#/track/${order.number}`)
  await expect(page.getByText(t.track.notFound)).toBeVisible()

  await page.goto(`./#/track/${order.number}?k=${TOKEN}`)
  await expect(page.getByText(order.number, { exact: true })).toBeVisible()
  await expect(page.locator('[aria-current="step"]')).toContainText(
    t.track.steps.preparing,
  )
  const text = await page.locator('main').innerText()
  for (const secret of [
    CUSTOMER.name,
    '551234567',
    order.district,
    order.notes,
    products[0].name,
  ]) {
    expect(text).not.toContain(secret)
  }
  await expect(page.getByText(t.track.privacy)).toBeVisible()
  expect(errors).toEqual([])
})

test('a driver turned off loses the orders at once, and logins only open their own screen', async ({
  page,
  context,
}) => {
  await seed(page, [makeOrder(mahamid, 1007)])
  await openDriver(page)
  await driverSignIn(page)
  await expect(
    orderCard(page, formatOrderNumber(mahamid.orderCode, 1007)),
  ).toBeVisible()
  // The owner turns the driver off (in the shared staff list).
  await setDriverActive(page, false)
  await expect(page.getByText(d.accountOff)).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(0)

  // A driver's login on the panel: a short note and a link to the drivers' screen.
  const panel = await context.newPage()
  await openPanel(panel)
  await setDriverActive(panel, true)
  await panel.getByLabel(a.login.email).fill(driver.email)
  await panel
    .getByLabel(a.login.password, { exact: true })
    .fill(driver.password)
  await panel.getByRole('button', { name: a.login.submit, exact: true }).click()
  await expect(panel.getByText(a.noAccessDriver)).toBeVisible()
  await expect(
    panel.getByRole('link', { name: a.openDriverScreen }),
  ).toHaveAttribute('href', 'driver.html')
  await expect(
    panel.getByRole('heading', { name: a.orders.title }),
  ).toHaveCount(0)

  // A manager's login on the drivers' screen: a link to the panel instead of orders.
  const other = await context.newPage()
  await openDriver(other)
  await fillLogin(other, manager)
  await expect(other.getByText(d.notDriver)).toBeVisible()
  await expect(other.getByRole('link', { name: d.openPanel })).toHaveAttribute(
    'href',
    'admin.html',
  )
  await expect(other.getByRole('heading', { name: d.today.title })).toHaveCount(
    0,
  )
})

test('an owner invites a driver for a branch from the Team screen; driver.html is not for search engines and can be installed', async ({
  page,
  request,
}) => {
  await openPanel(page)
  await panelSignIn(page, owner)
  await page
    .getByRole('navigation', { name: a.nav.label })
    .getByRole('button', { name: a.nav.users, exact: true })
    .click()
  const main = page.locator('main:visible')
  await main.getByRole('button', { name: a.users.invite }).click()
  await main.getByRole('radio', { name: a.users.roleDriver }).check()
  await main
    .getByRole('textbox', { name: a.users.name, exact: true })
    .fill('مندوب كيلو 14')
  await main
    .getByRole('textbox', { name: a.users.email, exact: true })
    .fill('k14-driver@example.com')
  await main.getByRole('radio', { name: 'كيلو 14' }).check()
  await main.getByRole('button', { name: a.users.send, exact: true }).click()
  await expect(
    main.getByText(
      fillIn(a.users.done.invitedDriver, {
        name: 'مندوب كيلو 14',
        email: 'k14-driver@example.com',
      }),
    ),
  ).toBeVisible()
  await expect(
    main.getByRole('heading', {
      name: fillIn(a.users.drivers, { count: 2 }),
    }),
  ).toBeVisible()

  const html = await (await request.get('./driver.html')).text()
  expect(html).toContain('name="robots" content="noindex, nofollow"')
  expect(html).toMatch(/rel="manifest" href="[^"]*driver\.webmanifest"/)
  const manifest = await (await request.get('./driver.webmanifest')).json()
  expect(manifest.display).toBe('standalone')
  expect(manifest.icons.map((icon) => icon.sizes)).toEqual([
    '192x192',
    '512x512',
  ])
  for (const icon of manifest.icons) {
    expect((await request.get(`./${icon.src}`)).ok()).toBe(true)
  }
})

test('the drivers’ screen in English: the sign-in and the orders fit at 360 px', async ({
  page,
}) => {
  const en = readDriverTexts('en')
  await seed(page, [makeOrder(mahamid, 1008)])
  const errors = await openDriver(page, 'en')
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  await page.getByLabel(en.login.email).fill(driver.email)
  await page
    .getByLabel(en.login.password, { exact: true })
    .fill(driver.password)
  await page.getByRole('button', { name: en.login.submit, exact: true }).click()
  await expect(
    page.getByRole('heading', { name: en.today.title }),
  ).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(1)
  expect(await noSidewaysScroll(page)).toBe(true)
  // Big targets for a thumb: every button and link of the orders at least 44 px tall.
  const small = await page
    .locator('main')
    .locator('button:visible, a:visible')
    .evaluateAll(
      (items) =>
        items.filter((item) => item.getBoundingClientRect().height < 44).length,
    )
  expect(small).toBe(0)
  expect(errors).toEqual([])
})
