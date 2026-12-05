// Branch settings (Stage C of docs/admin-plan.md): the panel saves a branch's delivery on or off,
// fees, minimum order, free-delivery amount and hours; the shop follows them; and the database
// (here its in-memory stand-in, which refuses like place_order) never accepts an order the saved
// settings forbid. The panel and the shop are two tabs of one browser, which share their data
// through localStorage like two computers share the database.
import { readFileSync } from 'node:fs'
import { MOCK_ACCOUNTS } from '../src/lib/backend/mockAccounts.js'
import { formatFees } from '../src/lib/delivery.js'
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
import { expect, test } from './test.js'

const readAdminTexts = (language) =>
  JSON.parse(
    readFileSync(
      new URL(`../src/i18n/admin.${language}.json`, import.meta.url),
      'utf8',
    ),
  )
const admin = { ar: readAdminTexts('ar'), en: readAdminTexts('en') }
const a = admin.ar
const t = texts.ar
const [owner, manager] = MOCK_ACCOUNTS
const mahamid = store.branches.find((branch) => branch.id === 'al-mahamid')
const kilo14 = store.branches.find((branch) => branch.id === 'kilo-14')
const [first] = products

// A delivery cart worth at least 40 SAR: more than the store's minimum of 20.
const QUANTITY = Math.ceil(40 / first.price)
const CART_TOTAL = first.price * QUANTITY

// ── The panel ──────────────────────────────────────────────────────────────────────────────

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
  const login = admin[language].login
  await page.getByLabel(login.email).fill(account.email)
  await page.getByLabel(login.password, { exact: true }).fill(account.password)
  await page.getByRole('button', { name: login.submit, exact: true }).click()
  await expect(
    page.getByRole('heading', { name: admin[language].orders.title }),
  ).toBeVisible()
}

async function openSettings(page, language = 'ar') {
  const texts = admin[language]
  await page
    .getByRole('navigation', { name: texts.nav.label })
    .getByRole('button', { name: texts.nav.settings })
    .click()
  await expect(
    page.getByRole('heading', { name: texts.settings.title, level: 1 }),
  ).toBeVisible()
}

// An owner signed in with the settings screen open on a branch.
async function openOwnerSettings(page, branchId = mahamid.id) {
  const errors = await openPanel(page)
  await signIn(page, owner)
  await openSettings(page)
  await page.locator('#settings-branch').selectOption(branchId)
  return errors
}

async function save(page) {
  await page.getByRole('button', { name: a.settings.save }).click()
}

async function expectSaved(page) {
  await expect(page.getByText(a.settings.saved)).toBeVisible()
}

// ── The shop ───────────────────────────────────────────────────────────────────────────────

// The shop in a second tab, with a delivery cart from Al Mahamid, and wa.me answered locally.
async function openShopCart(context, language = 'ar') {
  const shop = await context.newPage()
  await context.route('https://wa.me/**', (route) =>
    route.fulfill({ body: 'WhatsApp' }),
  )
  await chooseBranch(shop, 'delivery', mahamid.id)
  await fillCart(shop, [{ product: first, quantity: QUANTITY }])
  const errors = await openSite(shop, language, './#/cart')
  return { shop, errors }
}

function shopForm(shop) {
  return shop.getByRole('form', { name: t.order.title })
}

async function fillDetails(form) {
  await form.getByLabel(t.order.name, { exact: true }).fill('أحمد')
  await form.getByLabel(t.order.phone, { exact: true }).fill('0551234567')
  // The district is required for delivery.
  await form.getByLabel(t.order.district, { exact: true }).fill('حي النزهة')
  await form.getByRole('radio', { name: t.payment.card }).check()
}

// ── The tests ──────────────────────────────────────────────────────────────────────────────

test('the settings screen: an owner picks a branch and sees its saved values', async ({
  page,
}) => {
  const errors = await openOwnerSettings(page)
  const minimum = page.getByLabel(a.settings.rules.minimum)
  await expect(minimum).toHaveValue(String(store.delivery.minimumOrder))
  await expect(
    page.getByLabel(a.settings.rules.freeFrom, { exact: true }),
  ).toHaveValue(String(store.delivery.freeFrom))
  await expect(
    page.getByRole('checkbox', { name: a.settings.delivery.delivers }),
  ).toBeChecked()
  const zones = page.getByRole('group', {
    name: fillIn(a.settings.rules.zone, { number: 1 }),
  })
  await expect(zones.getByLabel(a.settings.rules.fee)).toHaveValue(
    String(store.delivery.zones[0].fee),
  )
  await expect(
    page
      .getByRole('group', { name: fillIn(a.settings.hours.row, { number: 1 }) })
      .getByLabel(a.settings.hours.daysAr, { exact: true }),
  ).toHaveValue(mahamid.hours[0].days_ar)

  // Al Harazat does not deliver today: the box is not ticked.
  await page.locator('#settings-branch').selectOption('al-harazat')
  await expect(
    page.getByRole('checkbox', { name: a.settings.delivery.delivers }),
  ).not.toBeChecked()
  expect(errors).toEqual([])
})

test('a saved minimum and free-delivery amount reach the shop, and the top strip follows', async ({
  page,
  context,
}) => {
  await openOwnerSettings(page)
  const minimum = CART_TOTAL + 15
  const freeFrom = CART_TOTAL + 215
  await page.getByLabel(a.settings.rules.minimum).fill(String(minimum))
  await page
    .getByLabel(a.settings.rules.freeFrom, { exact: true })
    .fill(String(freeFrom))
  await save(page)
  await expectSaved(page)

  // A shop page that opens now has the new rules: the cart is below the minimum.
  const { shop, errors } = await openShopCart(context)
  await expect(shop.locator('#minimum-hint')).toContainText(
    formatPrice(minimum, t.currency),
  )
  await expect(
    shop.getByText(fillIn(t.topStrip, { fee: 5, free: freeFrom })),
  ).toBeVisible()
  await expect(
    shop.getByText(
      fillIn(t.cart.untilFree, {
        missing: formatPrice(freeFrom - CART_TOTAL, t.currency),
      }),
    ),
  ).toBeVisible()
  expect(errors).toEqual([])
})

test('new fees show in the cart', async ({ page, context }) => {
  await openOwnerSettings(page)
  const zoneOne = page.getByRole('group', {
    name: fillIn(a.settings.rules.zone, { number: 1 }),
  })
  const zoneTwo = page.getByRole('group', {
    name: fillIn(a.settings.rules.zone, { number: 2 }),
  })
  await zoneOne.getByLabel(a.settings.rules.fee).fill('7')
  await zoneTwo.getByLabel(a.settings.rules.fee).fill('12')
  await save(page)
  await expectSaved(page)

  const { shop } = await openShopCart(context)
  const fees = formatFees(
    { zones: [{ fee: 7 }, { fee: 12 }] },
    'ar',
    t.currency,
  )
  await expect(
    shop.getByText(fillIn(t.order.delivery.feeUnknown, { fees })),
  ).toBeVisible()
})

test('a zone can be added and removed, and the settings are checked before they are saved', async ({
  page,
}) => {
  await openOwnerSettings(page)
  const zoneRows = page.getByRole('group', {
    name: new RegExp(`^${a.settings.rules.zone.replace(' {number}', ' ')}`),
  })
  await expect(zoneRows).toHaveCount(2)
  await page.getByRole('button', { name: a.settings.rules.addZone }).click()
  await expect(zoneRows).toHaveCount(3)

  // The new zone is empty: it is refused with the sentence for zones, and nothing is saved.
  await save(page)
  await expect(page.getByRole('alert')).toContainText(a.errors.invalid_zones)
  await page
    .getByRole('button', {
      name: fillIn(a.settings.rules.removeZone, { number: 3 }),
    })
    .click()
  await expect(zoneRows).toHaveCount(2)

  // Free delivery below the minimum makes no sense.
  await page.getByLabel(a.settings.rules.minimum).fill('50')
  await page.getByLabel(a.settings.rules.freeFrom, { exact: true }).fill('40')
  await save(page)
  await expect(page.getByRole('alert')).toContainText(
    a.errors.invalid_free_from,
  )
  await expect(page.getByText(a.settings.saved)).toHaveCount(0)

  // Nothing was saved: reloading shows the old values.
  await page.reload()
  await openSettings(page)
  await expect(page.getByLabel(a.settings.rules.minimum)).toHaveValue(
    String(store.delivery.minimumOrder),
  )
})

test('delivery switched off with a message: the chooser shows it, and pickup stays possible', async ({
  page,
  context,
}) => {
  await openOwnerSettings(page)
  const message = 'نجهّز التوصيل لهذا الفرع، ونعود إليكم قريبًا جدًا'
  await page
    .getByRole('checkbox', { name: a.settings.delivery.delivers })
    .uncheck()
  await page.getByLabel(a.settings.delivery.offMessageAr).fill(message)
  await save(page)
  await expectSaved(page)

  const shop = await context.newPage()
  await chooseBranch(shop, 'pickup', mahamid.id)
  await openSite(shop, 'ar', './')
  await shop.getByRole('button', { name: t.branchBar.change }).first().click()
  const chooser = shop.getByRole('dialog', { name: t.chooser.title })
  await chooser.getByRole('radio', { name: t.chooser.delivery }).check()
  await expect(chooser.getByText(message)).toBeVisible()
  // The branch is marked pickup only, and the dialog cannot confirm delivery from it.
  await expect(chooser.getByText(t.pickupOnly.badge).first()).toBeVisible()
  await expect(
    chooser.getByRole('button', { name: t.chooser.confirm }),
  ).toBeDisabled()
  await chooser.getByRole('button', { name: t.pickupOnly.pickup }).click()
  await expect(
    chooser.getByRole('button', { name: t.chooser.confirm }),
  ).toBeEnabled()
})

test('the database refuses a delivery order from a branch that stopped delivering, and the form follows', async ({
  page,
  context,
}) => {
  const { shop } = await openShopCart(context)
  const form = shopForm(shop)
  await fillDetails(form)

  // The staff switch delivery off while the customer's page still has the old settings.
  await openOwnerSettings(page)
  await page
    .getByRole('checkbox', { name: a.settings.delivery.delivers })
    .uncheck()
  await save(page)
  await expectSaved(page)

  await form.getByRole('button', { name: t.order.send }).click()
  await expect(form.getByRole('alert')).toHaveText(
    t.order.errors.branch_does_not_deliver,
  )
  // The window opened for WhatsApp is closed again: only the panel and the shop are left.
  await expect.poll(() => context.pages().length).toBe(2)
  // The page asked the database again: the branch no longer delivers, so the visitor chooses.
  await expect(
    form.getByRole('button', { name: t.order.chooseBranchButton }),
  ).toBeVisible()
})

test('the database refuses an order below a minimum raised after the page opened, and the form shows the new minimum', async ({
  page,
  context,
}) => {
  const { shop } = await openShopCart(context)
  const form = shopForm(shop)
  await fillDetails(form)
  await expect(shop.locator('#minimum-hint')).toHaveCount(0)

  await openOwnerSettings(page)
  const minimum = CART_TOTAL + 10
  await page.getByLabel(a.settings.rules.minimum).fill(String(minimum))
  await page
    .getByLabel(a.settings.rules.freeFrom, { exact: true })
    .fill(String(minimum + 100))
  await save(page)
  await expectSaved(page)

  await form.getByRole('button', { name: t.order.send }).click()
  await expect(form.getByRole('alert')).toHaveText(t.order.errors.below_minimum)
  await expect(shop.locator('#minimum-hint')).toContainText(
    formatPrice(minimum, t.currency),
  )
  await expect(form.getByRole('button', { name: t.order.send })).toBeDisabled()
})

test('a manager sees and saves only their own branch', async ({ page }) => {
  await openPanel(page)
  await signIn(page, manager)
  await openSettings(page)
  // No branch to choose, and the branch's own values are in the form.
  await expect(page.locator('#settings-branch')).toHaveCount(0)
  await page.getByLabel(a.settings.rules.minimum).fill('35')
  await save(page)
  await expectSaved(page)

  // An owner then sees Al Mahamid changed and Kilo 14 as it was.
  await page.getByRole('button', { name: a.header.signOut }).click()
  await signIn(page, owner)
  await openSettings(page)
  await page.locator('#settings-branch').selectOption(mahamid.id)
  await expect(page.getByLabel(a.settings.rules.minimum)).toHaveValue('35')
  await page.locator('#settings-branch').selectOption(kilo14.id)
  await expect(page.getByLabel(a.settings.rules.minimum)).toHaveValue(
    String(store.delivery.minimumOrder),
  )
})

test('new orders keep arriving while the settings screen is open', async ({
  page,
}) => {
  await openOwnerSettings(page)
  const shop = await page.context().newPage()
  await shop.goto('./')
  const now = new Date().toISOString()
  await shop.evaluate(
    ([key, value]) => localStorage.setItem(key, value),
    [
      'bayariq-mock-orders',
      JSON.stringify([
        {
          id: 'order-1',
          number: 'MH-1001',
          branchId: mahamid.id,
          mode: 'pickup',
          status: 'new',
          customerName: 'سارة',
          customerPhone: '966551234567',
          payment: 'card',
          subtotal: 30,
          deliveryFee: 0,
          total: 30,
          language: 'ar',
          createdAt: now,
          updatedAt: now,
          items: [],
          history: [],
        },
      ]),
    ],
  )
  await expect(page).toHaveTitle(
    fillIn(a.pageTitleWithNew, { screen: a.orders.title, count: 1 }),
  )
  // Back on the orders tab the order is there.
  await page
    .getByRole('navigation', { name: a.nav.label })
    .getByRole('button', { name: a.nav.orders })
    .click()
  await expect(
    page.getByRole('button', {
      name: fillIn(a.orders.openOrder, { number: 'MH-1001' }),
    }),
  ).toBeVisible()
})

test('the settings screen works in English and fits a phone', async ({
  page,
}) => {
  const errors = await openPanel(page, 'en')
  await signIn(page, owner, 'en')
  await openSettings(page, 'en')
  const en = admin.en
  await expect(page.getByLabel(en.settings.rules.minimum)).toBeVisible()
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.screenshot({
    path: 'screenshots/admin-settings-en-1280.png',
    fullPage: true,
  })

  await page.setViewportSize({ width: 360, height: 740 })
  const overflows = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  )
  expect(overflows).toBe(false)
  expect(errors).toEqual([])
})

test('at 360px in Arabic the settings screen fits without sideways scrolling', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 })
  const errors = await openOwnerSettings(page)
  await page.getByRole('button', { name: a.settings.rules.addZone }).click()
  const overflows = await page.evaluate(
    () =>
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
  )
  expect(overflows).toBe(false)
  await page.screenshot({
    path: 'screenshots/admin-settings-ar-360.png',
    fullPage: true,
  })
  expect(errors).toEqual([])
})
