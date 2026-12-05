// Offers and featured products (Stage D of docs/admin-plan.md): the panel's two screens, and the
// shop following them. The panel and the shop are two tabs of one browser, which share their data
// through localStorage like two computers share the database. No special prices in version 1: an
// offer lists products at their usual price, among them the POS's own offer items.
import { MOCK_ACCOUNTS } from '../src/lib/backend/mockAccounts.js'
import { formatPrice } from '../src/lib/price.js'
import { fillIn } from '../src/lib/text.js'
import {
  TEST_BRANCH,
  categories,
  categoryProducts,
  chooseBranch,
  openSite,
  products as defaultFeatured,
  rawCategoryProducts,
  texts,
} from './helpers.js'
import { admin, openPanel, openScreen, signIn } from './panelHelpers.js'
import { expect, test } from './test.js'

// The shop checks an offer's days in the browser's time zone, and the panel in Saudi time.
test.use({ timezoneId: 'Asia/Riyadh' })

const a = admin.ar
const t = texts.ar
const [owner, manager] = MOCK_ACCOUNTS

// Products as the test branch sells them, to pick from. Plain Arabic names that no other product
// shares, so a search finds exactly one and its buttons have a unique name.
const everyProduct = categories.flatMap(({ id }) => categoryProducts(id))
const nameCount = new Map()
for (const product of everyProduct) {
  nameCount.set(product.name, (nameCount.get(product.name) ?? 0) + 1)
}
const isPlain = (product) =>
  nameCount.get(product.name) === 1 &&
  /^[\u0600-\u06FF0-9 .+]+$/.test(product.name)
// The POS's own offer items: a name with عرض or "+".
const [posOffer, posOfferTwo] = everyProduct.filter(
  (product) =>
    /عرض|\+/.test(product.name) && !product.pickupOnly && isPlain(product),
)
// Dairy products that are not in the default featured list.
const [dairyOne, dairyTwo, dairyThree] = categoryProducts('dairy').filter(
  (product) => !product.featured && !product.pickupOnly && isPlain(product),
)
const pickupOnlyProduct = everyProduct.find(
  (product) => product.pickupOnly && isPlain(product),
)

// ── The panel ──────────────────────────────────────────────────────────────────────────────

function screen(page) {
  // The screens that are not on view stay on the page, hidden.
  return page.locator('main:visible')
}

async function addProduct(page, product) {
  await screen(page)
    .getByLabel(a.picker.label, { exact: true })
    .fill(product.name)
  await screen(page)
    .getByRole('button', {
      name: fillIn(a.picker.addLabel, { name: product.name }),
      exact: true,
    })
    .click()
  await expect(
    screen(page)
      .getByRole('list', { name: a.picker.listLabel })
      .getByText(product.name, { exact: true }),
  ).toBeVisible()
}

async function startOffer(page, { titleAr, titleEn = '' }) {
  await screen(page).getByRole('button', { name: a.offers.new }).click()
  await screen(page).getByLabel(a.offers.form.titleAr).fill(titleAr)
  await screen(page).getByLabel(a.offers.form.titleEn).fill(titleEn)
}

async function saveOffer(page) {
  await screen(page)
    .getByRole('button', { name: a.offers.form.save, exact: true })
    .click()
}

// An owner signed in on the offers screen.
async function openOwnerOffers(page, language = 'ar') {
  const errors = await openPanel(page, language)
  await signIn(page, owner, language)
  await openScreen(page, 'offers', language)
  return errors
}

// ── The shop ───────────────────────────────────────────────────────────────────────────────

async function openShop(context, { branchId = TEST_BRANCH, path = './' } = {}) {
  const shop = await context.newPage()
  await chooseBranch(shop, 'delivery', branchId)
  const errors = await openSite(shop, 'ar', path)
  return { shop, errors }
}

function offerBand(shop) {
  return shop.locator('#offers')
}

function productCards(shop) {
  return shop.locator('main article:has(h3 bdi[lang="ar"])')
}

// ── Offers ─────────────────────────────────────────────────────────────────────────────────

test('an offer made in the panel shows on the home page, and its page lists the products at their usual prices', async ({
  page,
  context,
}) => {
  test.skip(!posOffer || !posOfferTwo, 'no POS offer items in the data')
  const errors = await openOwnerOffers(page)
  await expect(screen(page).getByText(a.offers.empty)).toBeVisible()

  await startOffer(page, {
    titleAr: 'عرض نهاية الأسبوع',
    titleEn: 'Weekend offer',
  })
  await screen(page)
    .getByLabel(a.offers.form.detailsAr)
    .fill('منتجات مختارة بأسعارها المعتادة')
  await addProduct(page, posOffer)
  await addProduct(page, posOfferTwo)
  await saveOffer(page)
  await expect(screen(page).getByText(a.offers.form.saved)).toBeVisible()

  // The list shows it as running, for every branch, with two products.
  const row = screen(page).getByRole('listitem').filter({
    hasText: 'عرض نهاية الأسبوع',
  })
  await expect(row).toContainText(a.offers.status.running)
  await expect(row).toContainText(fillIn(a.offers.products, { count: 2 }))
  await expect(row).toContainText(
    fillIn(a.offers.for, { branches: a.offers.allBranches }),
  )

  // The shop has the offer on its home page, with a link to its products.
  const { shop, errors: shopErrors } = await openShop(context)
  await expect(offerBand(shop).getByRole('heading', { level: 3 })).toHaveText([
    'عرض نهاية الأسبوع',
  ])
  await expect(offerBand(shop)).toContainText('منتجات مختارة بأسعارها المعتادة')
  await offerBand(shop)
    .getByRole('link', {
      name: fillIn(t.offers.viewProductsLabel, { title: 'عرض نهاية الأسبوع' }),
    })
    .click()

  // Its page: the title, and the two products at the price the branch charges, no other price.
  await expect(
    shop.getByRole('heading', { name: 'عرض نهاية الأسبوع', level: 1 }),
  ).toBeVisible()
  await expect(productCards(shop)).toHaveCount(2)
  await expect(productCards(shop).first()).toContainText(posOffer.name)
  await expect(productCards(shop).first()).toContainText(
    formatPrice(posOffer.price, t.currency),
  )
  await expect(productCards(shop).nth(1)).toContainText(posOfferTwo.name)
  await expect(shop.getByText(t.offers.page.usualPrices)).toBeVisible()

  // Looks: the offer's page and the home page's band, on a phone and on a desktop.
  await shop.setViewportSize({ width: 360, height: 740 })
  await expect(productCards(shop).first()).toBeVisible()
  expect(
    await shop.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0)
  await shop.screenshot({
    path: 'screenshots/offer-page-ar-360.png',
    fullPage: true,
  })
  await shop.goto('./')
  await expect(offerBand(shop)).toBeVisible()
  await offerBand(shop).scrollIntoViewIfNeeded()
  await shop.setViewportSize({ width: 1280, height: 800 })
  await offerBand(shop).screenshot({
    path: 'screenshots/offers-band-ar-1280.png',
  })
  expect(errors).toEqual([])
  expect(shopErrors).toEqual([])
})

test('an offer can be paused, edited and deleted, and the shop follows each step', async ({
  page,
  context,
}) => {
  await openOwnerOffers(page)
  await startOffer(page, { titleAr: 'عرض الألبان' })
  await addProduct(page, dairyOne)
  await saveOffer(page)
  await expect(screen(page).getByText(a.offers.form.saved)).toBeVisible()

  const { shop } = await openShop(context)
  await expect(offerBand(shop)).toContainText('عرض الألبان')

  // Pause it: it stays in the panel, marked "paused", and leaves the shop.
  await screen(page)
    .getByRole('button', {
      name: fillIn(a.offers.editLabel, { title: 'عرض الألبان' }),
    })
    .click()
  await screen(page)
    .getByRole('checkbox', { name: a.offers.form.active })
    .uncheck()
  await saveOffer(page)
  await expect(
    screen(page).getByRole('listitem').filter({ hasText: 'عرض الألبان' }),
  ).toContainText(a.offers.status.paused)
  await shop.reload()
  await expect(shop.locator('main h1')).toBeVisible()
  await expect(offerBand(shop)).toHaveCount(0)

  // Edit it: a new title, switched on again, a second product.
  await screen(page)
    .getByRole('button', {
      name: fillIn(a.offers.editLabel, { title: 'عرض الألبان' }),
    })
    .click()
  await screen(page)
    .getByLabel(a.offers.form.titleAr)
    .fill('عرض الألبان الجديد')
  await screen(page)
    .getByRole('checkbox', { name: a.offers.form.active })
    .check()
  await addProduct(page, dairyTwo)
  await saveOffer(page)
  await shop.reload()
  await expect(offerBand(shop)).toContainText('عرض الألبان الجديد')

  // Delete it, after a question.
  await screen(page)
    .getByRole('button', {
      name: fillIn(a.offers.editLabel, { title: 'عرض الألبان الجديد' }),
    })
    .click()
  await screen(page).getByRole('button', { name: a.offers.form.delete }).click()
  await screen(page)
    .getByRole('button', { name: a.offers.form.confirmNo })
    .click()
  await expect(screen(page).getByText(a.offers.form.confirmDelete)).toHaveCount(
    0,
  )
  await screen(page).getByRole('button', { name: a.offers.form.delete }).click()
  await screen(page)
    .getByRole('button', { name: a.offers.form.confirmYes })
    .click()
  await expect(screen(page).getByText(a.offers.form.deleted)).toBeVisible()
  await expect(screen(page).getByText(a.offers.empty)).toBeVisible()
  await shop.reload()
  await expect(shop.locator('main h1')).toBeVisible()
  await expect(offerBand(shop)).toHaveCount(0)
})

test('an offer follows its days: one for the future waits, one in the past is over', async ({
  page,
  context,
}) => {
  await openOwnerOffers(page)
  // A first day in the future: scheduled, and not on the shop.
  await startOffer(page, { titleAr: 'عرض قادم' })
  await screen(page).getByLabel(a.offers.form.startsOn).fill('2099-01-01')
  await screen(page).getByLabel(a.offers.form.endsOn).fill('2099-01-10')
  await saveOffer(page)
  await expect(
    screen(page).getByRole('listitem').filter({ hasText: 'عرض قادم' }),
  ).toContainText(a.offers.status.scheduled)

  // The last day before today: ended.
  await startOffer(page, { titleAr: 'عرض منتهٍ' })
  await screen(page).getByLabel(a.offers.form.startsOn).fill('2020-01-01')
  await screen(page).getByLabel(a.offers.form.endsOn).fill('2020-01-10')
  await saveOffer(page)
  await expect(
    screen(page).getByRole('listitem').filter({ hasText: 'عرض منتهٍ' }),
  ).toContainText(a.offers.status.ended)
  // Running first, then scheduled, then ended.
  await expect(
    screen(page)
      .getByRole('list', { name: a.offers.listLabel })
      .getByRole('heading'),
  ).toHaveText(['عرض قادم', 'عرض منتهٍ'])

  const { shop } = await openShop(context)
  await expect(shop.locator('main h1')).toBeVisible()
  await expect(offerBand(shop)).toHaveCount(0)
})

test('the offer form is checked before it is saved', async ({ page }) => {
  await openOwnerOffers(page)
  await screen(page).getByRole('button', { name: a.offers.new }).click()

  // No title.
  await saveOffer(page)
  await expect(page.getByRole('alert')).toContainText(a.errors.invalid_title)

  // A last day before the first.
  await screen(page).getByLabel(a.offers.form.titleAr).fill('عرض')
  await screen(page).getByLabel(a.offers.form.startsOn).fill('2026-12-10')
  await screen(page).getByLabel(a.offers.form.endsOn).fill('2026-12-09')
  await saveOffer(page)
  await expect(page.getByRole('alert')).toContainText(a.errors.invalid_dates)

  // "Chosen branches" with no branch ticked.
  await screen(page).getByLabel(a.offers.form.endsOn).fill('2026-12-20')
  await screen(page)
    .getByRole('radio', { name: a.offers.form.chosenBranches })
    .check()
  await saveOffer(page)
  await expect(page.getByRole('alert')).toContainText(a.errors.invalid_branches)
  await expect(screen(page).getByText(a.offers.form.saved)).toHaveCount(0)
})

test('an offer for one branch shows only to that branch, and a manager can only make those', async ({
  page,
  context,
}) => {
  await openOwnerOffers(page)
  await startOffer(page, { titleAr: 'عرض لكل الفروع' })
  await saveOffer(page)
  await expect(screen(page).getByText(a.offers.form.saved)).toBeVisible()
  await page.getByRole('button', { name: a.header.signOut }).click()

  // The manager of Al Mahamid: no choice of branches, and the owner's offer is view only.
  await signIn(page, manager)
  await openScreen(page, 'offers')
  const ownersRow = screen(page).getByRole('listitem').filter({
    hasText: 'عرض لكل الفروع',
  })
  await expect(ownersRow).toContainText(a.offers.readOnly)
  await expect(
    screen(page).getByRole('button', {
      name: fillIn(a.offers.editLabel, { title: 'عرض لكل الفروع' }),
    }),
  ).toHaveCount(0)

  await startOffer(page, { titleAr: 'عرض المحاميد فقط' })
  await expect(screen(page).getByRole('radio')).toHaveCount(0)
  await expect(screen(page)).toContainText(
    fillIn(a.offers.form.ownBranch, { branch: 'المحاميد' }),
  )
  await saveOffer(page)
  await expect(screen(page).getByText(a.offers.form.saved)).toBeVisible()

  // Al Mahamid's visitors see both; Kilo 14's only the one for every branch.
  const mahamid = await openShop(context, { branchId: 'al-mahamid' })
  await expect(
    offerBand(mahamid.shop).getByRole('heading', { level: 3 }),
  ).toHaveText(['عرض لكل الفروع', 'عرض المحاميد فقط'])

  const kilo = await openShop(context, { branchId: 'kilo-14' })
  await expect(offerBand(kilo.shop)).toContainText('عرض لكل الفروع')
  await expect(offerBand(kilo.shop)).not.toContainText('عرض المحاميد فقط')
})

test('the picker only offers products that the offer’s branches sell', async ({
  page,
}) => {
  // A dairy product Al Mahamid sells and Al Harazat does not.
  const raw = rawCategoryProducts('dairy')
  const onlyMahamid = categoryProducts('dairy').find(
    (product) =>
      isPlain(product) &&
      raw.find((item) => item.id === product.id).prices['al-harazat'] ===
        undefined,
  )
  test.skip(!onlyMahamid, 'every dairy product is sold by Al Harazat too')
  await openOwnerOffers(page)
  await screen(page).getByRole('button', { name: a.offers.new }).click()
  await screen(page)
    .getByRole('radio', { name: a.offers.form.chosenBranches })
    .check()
  await screen(page).getByRole('checkbox', { name: 'الحرازات' }).check()
  await screen(page)
    .getByLabel(a.picker.label, { exact: true })
    .fill(onlyMahamid.name)
  await expect(screen(page).getByText(a.picker.none)).toBeVisible()

  // Add Al Mahamid to the offer's branches: now it is found.
  await screen(page).getByRole('checkbox', { name: 'المحاميد' }).check()
  await expect(
    screen(page).getByRole('button', {
      name: fillIn(a.picker.addLabel, { name: onlyMahamid.name }),
      exact: true,
    }),
  ).toBeVisible()
})

test('an offer address that does not exist is a friendly message, not a blank page', async ({
  context,
}) => {
  const { shop, errors } = await openShop(context, {
    path: './#/offer/nothing',
  })
  await expect(
    shop.getByRole('heading', { name: t.offers.page.goneTitle, level: 1 }),
  ).toBeVisible()
  await expect(shop.getByText(t.offers.page.gone)).toBeVisible()
  expect(errors).toEqual([])
})

// ── Featured products ──────────────────────────────────────────────────────────────────────

test('the featured list of a branch replaces the default one on its home page, in the order chosen', async ({
  page,
  context,
}) => {
  const errors = await openPanel(page)
  await signIn(page, owner)
  await openScreen(page, 'featured')
  await screen(page).locator('#featured-branch').selectOption(TEST_BRANCH)
  await expect(screen(page).getByText(a.featured.noChoice)).toBeVisible()

  await addProduct(page, dairyOne)
  await addProduct(page, dairyTwo)
  await addProduct(page, dairyThree)
  // Move the third one up to the front.
  await screen(page)
    .getByRole('button', {
      name: fillIn(a.picker.moveUp, { name: dairyThree.name }),
    })
    .click()
  await screen(page)
    .getByRole('button', {
      name: fillIn(a.picker.moveUp, { name: dairyThree.name }),
    })
    .click()
  await screen(page).getByRole('button', { name: a.featured.save }).click()
  await expect(screen(page).getByText(a.featured.saved)).toBeVisible()

  const { shop, errors: shopErrors } = await openShop(context)
  const row = shop.locator('#featured-row')
  await expect(row.locator('article h3 bdi[lang="ar"]')).toHaveText([
    dairyThree.name,
    dairyOne.name,
    dairyTwo.name,
  ])
  // The prices are the branch's.
  await expect(row.locator('article').first()).toContainText(
    formatPrice(dairyThree.price, t.currency),
  )
  // Another branch has made no choice: its home page keeps the default list.
  const kilo = await openShop(context, { branchId: 'kilo-14' })
  await expect(
    kilo.shop.locator('#featured-row article h3 bdi[lang="ar"]').first(),
  ).toBeVisible()
  const kiloNames = await kilo.shop
    .locator('#featured-row article h3 bdi[lang="ar"]')
    .allTextContents()
  expect(kiloNames).not.toContain(dairyThree.name)

  // Remove the list: the default one is back.
  await screen(page).getByRole('button', { name: a.featured.clear }).click()
  await screen(page).getByRole('button', { name: a.featured.save }).click()
  await expect(screen(page).getByText(a.featured.savedDefault)).toBeVisible()
  await shop.reload()
  await expect(
    shop.locator('#featured-row article h3 bdi[lang="ar"]').first(),
  ).toHaveText(defaultFeatured[0].name)
  expect(errors).toEqual([])
  expect(shopErrors).toEqual([])
})

test('a manager features products for their own branch only, and a pickup-only product cannot be picked', async ({
  page,
  context,
}) => {
  test.skip(!pickupOnlyProduct, 'no pickup-only product in the data')
  await openPanel(page)
  await signIn(page, manager)
  await openScreen(page, 'featured')
  // No choice of branch.
  await expect(screen(page).locator('#featured-branch')).toHaveCount(0)

  // A carton or pack (pickup only) is not offered.
  await screen(page).getByLabel(a.picker.label).fill(pickupOnlyProduct.name)
  await expect(screen(page).getByText(a.picker.none)).toBeVisible()
  await expect(
    screen(page).getByRole('button', {
      name: fillIn(a.picker.addLabel, { name: pickupOnlyProduct.name }),
      exact: true,
    }),
  ).toHaveCount(0)

  await addProduct(page, dairyOne)
  await screen(page).getByRole('button', { name: a.featured.save }).click()
  await expect(screen(page).getByText(a.featured.saved)).toBeVisible()

  const { shop } = await openShop(context)
  await expect(
    shop.locator('#featured-row article h3 bdi[lang="ar"]'),
  ).toHaveText([dairyOne.name])
})

test('a saved featured list is still there after choosing another branch and after a reload', async ({
  page,
}) => {
  await openPanel(page)
  await signIn(page, owner)
  await openScreen(page, 'featured')
  await screen(page).locator('#featured-branch').selectOption(TEST_BRANCH)
  await addProduct(page, dairyOne)
  await screen(page).getByRole('button', { name: a.featured.save }).click()
  await expect(screen(page).getByText(a.featured.saved)).toBeVisible()

  // Another branch, then back: the saved list is there.
  await screen(page).locator('#featured-branch').selectOption('kilo-14')
  await expect(screen(page).getByText(a.featured.noChoice)).toBeVisible()
  await screen(page).locator('#featured-branch').selectOption(TEST_BRANCH)
  await expect(
    screen(page)
      .getByRole('list', { name: a.picker.listLabel })
      .getByText(dairyOne.name, { exact: true }),
  ).toBeVisible()
  // The login lasts for the tab (like the real one lasts for the browser), so a reload stays in.
  await page.reload()
  await expect(
    page.getByRole('heading', { name: a.orders.title }),
  ).toBeVisible()
  await openScreen(page, 'featured')
  await screen(page).locator('#featured-branch').selectOption(TEST_BRANCH)
  await expect(
    screen(page)
      .getByRole('list', { name: a.picker.listLabel })
      .getByText(dairyOne.name, { exact: true }),
  ).toBeVisible()
})

// ── Looks ──────────────────────────────────────────────────────────────────────────────────

test('the offers screen at 1280 px in English and at 360 px in Arabic: no sideways scrolling', async ({
  page,
}) => {
  test.skip(!dairyOne, 'no dairy product')
  const errors = await openOwnerOffers(page, 'en')
  const en = admin.en
  await screen(page).getByRole('button', { name: en.offers.new }).click()
  await screen(page).getByLabel(en.offers.form.titleAr).fill('عرض الألبان')
  await screen(page).getByLabel(en.offers.form.titleEn).fill('Dairy offer')
  await screen(page).getByLabel(en.picker.label).fill(dairyOne.name)
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.screenshot({
    path: 'screenshots/admin-offers-en-1280.png',
    fullPage: true,
  })

  await page.setViewportSize({ width: 360, height: 740 })
  await page.getByRole('button', { name: texts.en.switchLanguage }).click()
  await expect(screen(page).getByLabel(a.offers.form.titleAr)).toBeVisible()
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
  await page.screenshot({
    path: 'screenshots/admin-offers-ar-360.png',
    fullPage: true,
  })
  expect(errors).toEqual([])
})
