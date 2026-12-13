// The control panel (admin.html, Stage B of docs/admin-plan.md): sign in, the live orders, the
// status steps and the filters. These run against the in-memory panel backend
// (src/lib/backend/adminMock.js) with its two test logins, and the shop's in-memory backend
// (mock.js) in another tab, which share their orders through localStorage like two computers share
// the database.
import { readFileSync } from 'node:fs'
import { MOCK_ACCOUNTS } from '../src/lib/backend/mockAccounts.js'
import { formatOrderNumber } from '../src/lib/orderNumber.js'
import { fillIn } from '../src/lib/text.js'
import { chooseBranch, fillCart, products, store, texts } from './helpers.js'
import { expect, test } from './test.js'

const readAdminTexts = (language) =>
  JSON.parse(
    readFileSync(
      new URL(`../src/i18n/admin.${language}.json`, import.meta.url),
      'utf8',
    ),
  )
const adminAr = readAdminTexts('ar')
const adminEn = readAdminTexts('en')
const admin = { ar: adminAr, en: adminEn }
const a = adminAr
const [owner, manager] = MOCK_ACCOUNTS
const mahamid = store.branches.find((branch) => branch.id === 'al-mahamid')
const kilo14 = store.branches.find((branch) => branch.id === 'kilo-14')

// An order as the panel's backend gives it, with its items and history.
function makeOrder(branch, sequence, changes = {}) {
  const createdAt = changes.createdAt ?? new Date().toISOString()
  return {
    id: `order-${branch.id}-${sequence}`,
    number: formatOrderNumber(branch.orderCode, sequence),
    branchId: branch.id,
    mode: 'pickup',
    status: 'new',
    cancelReason: null,
    customerName: 'سارة',
    customerPhone: '966551234567',
    district: null,
    preferredTime: 'بعد العصر',
    notes: null,
    extraItems: null,
    payment: 'cash',
    changeNote: 100,
    locationUrl: null,
    distanceKm: null,
    subtotal: 30,
    deliveryFee: 0,
    total: 30,
    language: 'ar',
    createdAt,
    updatedAt: createdAt,
    items: [
      {
        posCode: products[0].id,
        name: products[0].name,
        unit: products[0].unit,
        quantity: 2,
        unitPrice: 15,
        lineTotal: 30,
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

function seedOrders(page, orders) {
  return page.addInitScript((value) => {
    // Only once: a reload keeps what the test changed.
    if (!localStorage.getItem('bayariq-mock-orders')) {
      localStorage.setItem('bayariq-mock-orders', value)
    }
  }, JSON.stringify(orders))
}

// Opens the panel in a language and collects console errors.
async function openPanel(page, language = 'ar') {
  const errors = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(
    (value) => localStorage.setItem('bayariq-language', value),
    language,
  )
  await page.goto('./admin.html')
  return errors
}

async function signIn(page, account, language = 'ar') {
  const texts = admin[language].login
  await page.getByLabel(texts.email).fill(account.email)
  await page.getByLabel(texts.password, { exact: true }).fill(account.password)
  await page.getByRole('button', { name: texts.submit, exact: true }).click()
  await expect(
    page.getByRole('heading', { name: admin[language].orders.title }),
  ).toBeVisible()
}

function orderButton(page, number) {
  return page.getByRole('button', {
    name: fillIn(a.orders.openOrder, { number }),
  })
}

function details(page, number) {
  return page.getByRole('dialog', {
    name: fillIn(a.details.title, { number }),
  })
}

async function noSidewaysScroll(page) {
  return page.evaluate(
    () =>
      document.documentElement.scrollWidth <=
      document.documentElement.clientWidth,
  )
}

test('the panel is its own page, kept out of search engines, in Arabic and right to left', async ({
  page,
}) => {
  const errors = await openPanel(page)
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    'content',
    'noindex, nofollow',
  )
  await expect(page.locator('html')).toHaveAttribute('lang', 'ar')
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
  await expect(page).toHaveTitle(fillIn(a.pageTitle, { screen: a.login.title }))
  await expect(page.getByRole('heading', { name: a.login.title })).toBeVisible()
  // Invite only: there is no way to make an account.
  await expect(page.getByText(a.login.inviteOnly)).toBeVisible()
  expect(errors).toEqual([])
})

test('the shop never loads the panel or the Supabase library', async ({
  page,
}) => {
  await page.goto('./')
  await expect(page.locator('main h1, main h2').first()).toBeVisible()
  const scripts = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .map((entry) => entry.name)
      .filter((name) => name.endsWith('.js')),
  )
  expect(scripts.filter((name) => /admin/.test(name))).toEqual([])
  for (const url of scripts) {
    const path = new URL(url).pathname.replace('/bayariq-website/', '')
    expect(readFileSync(`dist-e2e/${path}`, 'utf8'), path).not.toMatch(
      /GoTrueClient|RealtimeClient/,
    )
  }
})

test('a wrong password is refused with a clear message; "forgot password" sends a link', async ({
  page,
}) => {
  await openPanel(page)
  await page.getByLabel(a.login.email).fill(owner.email)
  await page.getByLabel(a.login.password, { exact: true }).fill('wrong')
  await page.getByRole('button', { name: a.login.submit, exact: true }).click()
  await expect(page.getByRole('alert')).toHaveText(a.errors.invalid_login)

  await page.getByRole('button', { name: a.login.forgot }).click()
  await expect(
    page.getByRole('heading', { name: a.login.resetTitle }),
  ).toBeVisible()
  await page.getByRole('button', { name: a.login.resetSubmit }).click()
  await expect(page.getByRole('alert')).toHaveText(a.login.resetSent)
  await page.getByRole('button', { name: a.login.back }).click()
  await expect(page.getByRole('heading', { name: a.login.title })).toBeVisible()
})

test('an owner sees every branch, filters by branch, status and date, and signs out', async ({
  page,
}) => {
  const threeDaysAgo = new Date(Date.now() - 3 * 86_400_000).toISOString()
  await seedOrders(page, [
    makeOrder(mahamid, 1001),
    makeOrder(kilo14, 1002, { status: 'preparing' }),
    makeOrder(mahamid, 1003, { status: 'picked_up', createdAt: threeDaysAgo }),
  ])
  const errors = await openPanel(page)
  await signIn(page, owner)
  await expect(page.getByRole('banner')).toContainText(owner.staff.displayName)
  await expect(page.getByRole('banner')).toContainText(a.header.owner)

  // Open orders by default: the finished one is not listed.
  await expect(orderButton(page, 'MH-1001')).toBeVisible()
  await expect(orderButton(page, 'K14-1002')).toBeVisible()
  await expect(orderButton(page, 'MH-1003')).toHaveCount(0)
  await expect(
    page.getByText(fillIn(a.orders.count, { count: 2 })),
  ).toBeVisible()
  // One order waits for its first step: the badge and the tab title say so.
  await expect(
    page.getByText(fillIn(a.orders.newOrders, { count: 1 })),
  ).toBeVisible()
  await expect(page).toHaveTitle(
    fillIn(a.pageTitleWithNew, { screen: a.orders.title, count: 1 }),
  )

  // The two quick buttons cover open and all orders; the rest is folded under one line.
  await expect(
    page.getByRole('button', { name: a.orders.open, exact: true }),
  ).toHaveAttribute('aria-pressed', 'true')
  await page.getByText(a.orders.moreFilters).click()
  await page.getByLabel(a.orders.branch).selectOption('kilo-14')
  await expect(orderButton(page, 'MH-1001')).toHaveCount(0)
  await expect(orderButton(page, 'K14-1002')).toBeVisible()

  await page.getByLabel(a.orders.branch).selectOption('')
  await page.getByLabel(a.orders.status).selectOption('all')
  await expect(orderButton(page, 'MH-1003')).toBeVisible()
  const today = new Date().toLocaleDateString('en-CA')
  await page.getByLabel(a.orders.from).fill(today)
  await expect(orderButton(page, 'MH-1003')).toHaveCount(0)
  await expect(orderButton(page, 'MH-1001')).toBeVisible()

  await page.getByRole('button', { name: a.orders.clearFilters }).click()
  await expect(page.getByLabel(a.orders.status)).toHaveValue('open')

  await page.getByRole('button', { name: a.header.signOut }).click()
  await expect(page.getByRole('heading', { name: a.login.title })).toBeVisible()
  expect(errors).toEqual([])
})

test('a manager sees only their own branch, without a branch filter', async ({
  page,
}) => {
  await seedOrders(page, [makeOrder(mahamid, 1001), makeOrder(kilo14, 1002)])
  await openPanel(page)
  await signIn(page, manager)
  await expect(page.getByRole('banner')).toContainText(
    `${a.header.manager} · ${mahamid.district_ar}`,
  )
  await expect(orderButton(page, 'MH-1001')).toBeVisible()
  await expect(orderButton(page, 'K14-1002')).toHaveCount(0)
  await expect(page.getByLabel(a.orders.branch)).toHaveCount(0)
})

test('a list that cannot load says so clearly, never “no orders”, and loads again on “Try again”', async ({
  page,
}) => {
  await seedOrders(page, [makeOrder(mahamid, 1001)])
  await openPanel(page)
  await signIn(page, owner)
  await expect(orderButton(page, 'MH-1001')).toBeVisible()
  // The database stops answering: the next load fails.
  await page.evaluate(() =>
    localStorage.setItem('bayariq-mock-backend', 'orders-offline'),
  )
  await page.getByRole('button', { name: a.orders.all }).click()
  const alert = page
    .getByRole('alert')
    .filter({ hasText: a.orders.loadError.title })
  await expect(alert).toContainText(a.orders.loadError.title)
  await expect(alert).toContainText(a.orders.loadError.offline)
  await expect(page.getByText(a.orders.emptyOpenTitle)).toHaveCount(0)
  await expect(page.getByText(a.orders.empty, { exact: true })).toHaveCount(0)
  await page.evaluate(() => localStorage.removeItem('bayariq-mock-backend'))
  await alert.getByRole('button', { name: a.errors.retry }).click()
  await expect(orderButton(page, 'MH-1001')).toBeVisible()
  await expect(alert).toHaveCount(0)
})

test('a login the database no longer takes as staff gets “no access” with Sign out, not an empty list', async ({
  page,
}) => {
  await seedOrders(page, [makeOrder(mahamid, 1001)])
  await openPanel(page)
  await signIn(page, manager)
  await expect(orderButton(page, 'MH-1001')).toBeVisible()
  // An owner turns this manager off in another tab (the shared staff list of the mocks).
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
  await page.evaluate(
    ([id, defaults]) => {
      const key = 'bayariq-mock-staff'
      const list = JSON.parse(localStorage.getItem(key) ?? 'null') ?? defaults
      localStorage.setItem(
        key,
        JSON.stringify(
          list.map((row) =>
            row.userId === id ? { ...row, active: false } : row,
          ),
        ),
      )
    },
    [manager.id, people],
  )
  await page.getByRole('button', { name: a.orders.all }).click()
  const alert = page
    .getByRole('alert')
    .filter({ hasText: a.orders.loadError.noAccessTitle })
  await expect(alert).toContainText(a.orders.loadError.noAccessTitle)
  await expect(alert).toContainText(a.orders.loadError.not_allowed)
  await expect(orderButton(page, 'MH-1001')).toHaveCount(0)
  await expect(page.getByText(a.orders.emptyOpenTitle)).toHaveCount(0)
  await alert.getByRole('button', { name: a.orders.loadError.signOut }).click()
  await expect(page.getByLabel(a.login.email)).toBeVisible()
})

test('an order sent on the shop appears live in the panel, with the badge and the tab title', async ({
  page,
  context,
}) => {
  await openPanel(page)
  await signIn(page, owner)
  await expect(page.getByText(a.orders.emptyOpenTitle)).toBeVisible()
  await expect(page.getByText(a.orders.emptyOpen)).toBeVisible()
  await expect(
    page.getByRole('status').filter({ hasText: a.orders.live }),
  ).toHaveText(a.orders.live)

  // The customer, in another tab of the same browser.
  const shop = await context.newPage()
  await context.route('https://wa.me/**', (route) =>
    route.fulfill({ body: 'WhatsApp' }),
  )
  await chooseBranch(shop, 'pickup', mahamid.id)
  await fillCart(shop, [{ product: products[0], quantity: 2 }])
  await shop.goto('./#/cart')
  const form = shop.getByRole('form', { name: texts.ar.order.title })
  await form.getByLabel(texts.ar.order.name, { exact: true }).fill('أحمد')
  await form
    .getByLabel(texts.ar.order.phone, { exact: true })
    .fill('0551234567')
  await form.getByRole('radio', { name: texts.ar.payment.card }).check()
  await form.getByRole('button', { name: texts.ar.order.send }).click()
  await expect(
    shop.getByRole('heading', { name: texts.ar.order.confirmation.title }),
  ).toBeVisible()

  // The panel did not reload: the order is simply there.
  await expect(orderButton(page, 'MH-1001')).toBeVisible()
  await expect(
    page.getByText(fillIn(a.orders.newOrders, { count: 1 })),
  ).toBeVisible()
  await expect(page).toHaveTitle(
    fillIn(a.pageTitleWithNew, { screen: a.orders.title, count: 1 }),
  )

  await orderButton(page, 'MH-1001').click()
  const dialog = details(page, 'MH-1001')
  await expect(dialog).toContainText(products[0].name)
  await expect(dialog).toContainText('0551234567')
  await expect(dialog).toContainText(texts.ar.order.message.card)
  await expect(
    dialog.getByRole('link', { name: a.details.call }),
  ).toHaveAttribute('href', 'tel:+966551234567')
  await expect(
    dialog.getByRole('link', { name: a.details.whatsapp }),
  ).toHaveAttribute('href', 'https://wa.me/966551234567')
})

test('a pickup order goes new → preparing → ready → picked up, and each step is in its history with who did it', async ({
  page,
}) => {
  await seedOrders(page, [makeOrder(mahamid, 1001)])
  await openPanel(page)
  await signIn(page, manager)
  await orderButton(page, 'MH-1001').click()
  const dialog = details(page, 'MH-1001')
  await expect(dialog).toContainText(
    fillIn(texts.ar.order.message.cashChange, { note: 100 }),
  )
  const history = dialog.getByRole('region', { name: a.details.history })
  await expect(history).toContainText(a.details.byCustomer)

  for (const step of ['preparing', 'ready_for_pickup', 'picked_up']) {
    await dialog.getByRole('button', { name: a.actions[step] }).click()
    await expect(history).toContainText(a.status[step])
  }
  await expect(history).toContainText(manager.staff.displayName)
  await expect(dialog).toContainText(a.details.finished)
  await expect(
    dialog.getByRole('button', { name: a.actions.cancelled }),
  ).toHaveCount(0)

  // Finished: it leaves the open orders when the dialog closes.
  await dialog.getByRole('button', { name: a.details.close }).click()
  await expect(dialog).toHaveCount(0)
  await expect(orderButton(page, 'MH-1001')).toHaveCount(0)
  await expect(
    page.getByText(fillIn(a.orders.newOrders, { count: 1 })),
  ).toHaveCount(0)
})

test('a delivery order goes out for delivery; cancelling needs a reason, which is kept', async ({
  page,
}) => {
  await seedOrders(page, [
    makeOrder(mahamid, 1001, {
      mode: 'delivery',
      deliveryFee: null,
      total: 30,
    }),
    makeOrder(mahamid, 1002),
  ])
  await openPanel(page)
  await signIn(page, owner)

  await orderButton(page, 'MH-1001').click()
  let dialog = details(page, 'MH-1001')
  await expect(dialog).toContainText(a.details.feeToConfirm)
  await dialog.getByRole('button', { name: a.actions.preparing }).click()
  await expect(
    dialog.getByRole('button', { name: a.actions.out_for_delivery }),
  ).toBeVisible()
  await expect(
    dialog.getByRole('button', { name: a.actions.ready_for_pickup }),
  ).toHaveCount(0)
  await page.keyboard.press('Escape')

  await orderButton(page, 'MH-1002').click()
  dialog = details(page, 'MH-1002')
  await dialog.getByRole('button', { name: a.actions.cancelled }).click()
  const reason = dialog.getByLabel(a.details.cancelReason)
  await dialog.getByRole('button', { name: a.details.confirmCancel }).click()
  expect(await reason.evaluate((input) => input.validity.valueMissing)).toBe(
    true,
  )
  await reason.fill('العميل ألغى بالهاتف')
  await dialog.getByRole('button', { name: a.details.confirmCancel }).click()
  await expect(
    dialog.getByRole('region', { name: a.details.history }),
  ).toContainText('العميل ألغى بالهاتف')
  await expect(dialog).toContainText(a.details.finished)
})

test('the panel switches to English, left to right, and back', async ({
  page,
}) => {
  await seedOrders(page, [makeOrder(mahamid, 1001)])
  await openPanel(page)
  await signIn(page, owner)
  await page.getByRole('button', { name: texts.ar.switchLanguage }).click()
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
  await expect(
    page.getByRole('heading', { name: adminEn.orders.title }),
  ).toBeVisible()
  await expect(
    page.getByRole('cell', { name: adminEn.status.new }),
  ).toBeVisible()
  await page.getByRole('button', { name: texts.en.switchLanguage }).click()
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl')
})

for (const [language, width] of [
  ['ar', 360],
  ['en', 1280],
]) {
  test(`at ${width}px in ${language} the orders and an order's details fit, without console errors (screenshot)`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    await seedOrders(page, [
      makeOrder(mahamid, 1001),
      makeOrder(kilo14, 1002, { status: 'preparing', mode: 'delivery' }),
    ])
    const errors = await openPanel(page, language)
    await signIn(page, owner, language)
    expect(await noSidewaysScroll(page)).toBe(true)
    await page.screenshot({
      path: `screenshots/admin-orders-${language}-${width}.png`,
      fullPage: true,
    })
    await page
      .getByRole('button', {
        name: fillIn(admin[language].orders.openOrder, { number: 'MH-1001' }),
      })
      .or(page.getByRole('button', { name: /MH-1001/ }))
      .first()
      .click()
    await expect(page.getByRole('dialog')).toBeVisible()
    expect(await noSidewaysScroll(page)).toBe(true)
    await page.screenshot({
      path: `screenshots/admin-order-${language}-${width}.png`,
    })
    expect(errors).toEqual([])
  })
}
