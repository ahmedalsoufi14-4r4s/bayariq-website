// Offers and featured products in the panel (Stage D of docs/admin-plan.md, reworked for shop
// managers): the five offer steps, the product search, the calendar, the picture, and the shop
// following them. The panel and the shop are two tabs of one browser, which share their data
// through localStorage like two computers share the database. No special prices in version 1: an
// offer lists products at their usual price, among them the POS's own offer items.
import { Buffer } from 'node:buffer'
import { MOCK_ACCOUNTS } from '../src/lib/backend/mockAccounts.js'
import { formatDayName } from '../src/lib/offers.js'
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

// The shop checks an offer's days in Saudi time whatever the computer's zone is; most of these
// tests run in Saudi time itself, and one below in another zone.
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
const isPlainName = (name) => /^[؀-ۿ0-9 .+]+$/.test(name)
const isPlain = (product) =>
  nameCount.get(product.name) === 1 && isPlainName(product.name)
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
// A product Al Mahamid sells and Al Harazat does not (so choosing only Al Harazat leaves it
// unsold), and one that Al Mahamid does not sell but another branch does.
const rawProducts = categories.flatMap(({ id }) => rawCategoryProducts(id))
const rawNameCount = new Map()
for (const product of rawProducts) {
  rawNameCount.set(product.name, (rawNameCount.get(product.name) ?? 0) + 1)
}
const isUniqueRaw = (product) =>
  rawNameCount.get(product.name) === 1 && isPlainName(product.name)
const onlyMahamid = rawProducts.find(
  (product) =>
    isUniqueRaw(product) &&
    product.prices['al-mahamid'] !== undefined &&
    product.prices['al-harazat'] === undefined &&
    !product.pickupOnly,
)
const notMahamid = rawProducts.find(
  (product) =>
    isUniqueRaw(product) &&
    product.prices['al-mahamid'] === undefined &&
    Object.keys(product.prices).length > 0,
)

// ── The panel ──────────────────────────────────────────────────────────────────────────────

function screen(page) {
  // The screens that are not on view stay on the page, hidden.
  return page.locator('main:visible')
}

// Types in the product search and taps the product's "+".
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

function button(page, name) {
  return screen(page).getByRole('button', { name, exact: true })
}

function nextStep(page) {
  return button(page, a.wizard.next).click()
}

// The offer's step buttons (1 to 5) at the top of the steps.
function stepButton(page, number, name) {
  return screen(page).getByRole('button', {
    name: fillIn(a.wizard.stepLabel, { number, name }),
  })
}

function stepHeading(page, name) {
  return screen(page).getByRole('heading', {
    name: a.wizard.headings[name],
    level: 3,
  })
}

async function fillName(page, titleAr, { titleEn = '', detailsAr = '' } = {}) {
  await screen(page)
    .getByLabel(a.wizard.name.title, { exact: true })
    .fill(titleAr)
  if (detailsAr) {
    await screen(page)
      .getByLabel(a.wizard.name.details, { exact: true })
      .fill(detailsAr)
  }
  if (titleEn) {
    await screen(page).getByText(a.wizard.name.english, { exact: true }).click()
    await screen(page)
      .getByLabel(a.wizard.name.titleEn, { exact: true })
      .fill(titleEn)
  }
}

// Goes through the five steps and publishes: the name, the products, a day shortcut (or the
// days as they are), the branches (null: as they are), and Publish.
async function makeOffer(
  page,
  {
    titleAr,
    titleEn = '',
    detailsAr = '',
    products = [],
    days = null,
    branches = null,
    publish = true,
  },
) {
  await button(page, a.offers.new).click()
  await fillName(page, titleAr, { titleEn, detailsAr })
  await nextStep(page)
  for (const product of products) await addProduct(page, product)
  await nextStep(page)
  if (days) await button(page, a.calendar[days]).click()
  await nextStep(page)
  if (branches) {
    await screen(page)
      .getByRole('radio', { name: a.wizard.branches.chosen })
      .check()
    for (const name of branches) {
      await screen(page).getByRole('checkbox', { name }).check()
    }
  }
  await nextStep(page)
  await button(page, publish ? a.wizard.publish : a.wizard.saveHidden).click()
}

// An owner signed in on the offers screen.
async function openOwnerOffers(page, language = 'ar') {
  const errors = await openPanel(page, language)
  await signIn(page, owner, language)
  await openScreen(page, 'offers', language)
  return errors
}

// Offers already saved when the panel opens (the in-memory database's own key).
function seedOffers(page, offers) {
  return page.addInitScript((value) => {
    if (!localStorage.getItem('bayariq-mock-offers')) {
      localStorage.setItem('bayariq-mock-offers', value)
    }
  }, JSON.stringify(offers))
}

function seededOffer(titleAr, startsOn, endsOn, changes = {}) {
  return {
    id: `seed-${titleAr}`,
    titleAr,
    titleEn: '',
    detailsAr: '',
    detailsEn: '',
    startsOn,
    endsOn,
    branchIds: null,
    active: true,
    image: null,
    items: [],
    itemCategories: {},
    ...changes,
  }
}

function offerRow(page, title) {
  return screen(page).getByRole('listitem').filter({ hasText: title })
}

// ── The shop ───────────────────────────────────────────────────────────────────────────────

async function openShop(
  context,
  { branchId = TEST_BRANCH, path = './', language = 'ar' } = {},
) {
  const shop = await context.newPage()
  await chooseBranch(shop, 'delivery', branchId)
  const errors = await openSite(shop, language, path)
  return { shop, errors }
}

function offerBand(shop) {
  return shop.locator('#offers')
}

function productCards(shop) {
  return shop.locator('main article:has(h3 bdi[lang="ar"])')
}

// ── Offers ─────────────────────────────────────────────────────────────────────────────────

test('an offer made in five steps shows on the home page, and its page lists the products at their usual prices', async ({
  page,
  context,
}) => {
  test.skip(!posOffer || !posOfferTwo, 'no POS offer items in the data')
  const errors = await openOwnerOffers(page)
  // An empty screen says what to do next.
  await expect(screen(page).getByText(a.offers.emptyTitle)).toBeVisible()
  await expect(screen(page).getByText(a.offers.empty)).toBeVisible()

  await button(page, a.offers.new).click()
  // Step 1: the name (English is optional and folded away).
  await expect(
    screen(page).getByText(
      fillIn(a.wizard.progress, {
        current: 1,
        total: 5,
        name: a.wizard.steps.name,
      }),
    ),
  ).toBeVisible()
  await expect(stepHeading(page, 'name')).toBeVisible()
  await expect(screen(page).getByLabel(a.wizard.name.titleEn)).toBeHidden()
  await fillName(page, 'عرض نهاية الأسبوع', {
    detailsAr: 'منتجات مختارة بأسعارها المعتادة',
  })
  await nextStep(page)

  // Step 2: the products, from one search box. A short confirmation after each.
  await expect(stepHeading(page, 'products')).toBeVisible()
  await addProduct(page, posOffer)
  await expect(
    screen(page).getByText(fillIn(a.picker.added, { name: posOffer.name })),
  ).toBeVisible()
  await addProduct(page, posOfferTwo)
  await expect(
    screen(page).getByText(fillIn(a.picker.chosenTitle, { count: 2, max: 40 })),
  ).toBeVisible()
  await nextStep(page)

  // Step 3: the days, as they start (today to a week ahead). Step 4: every branch.
  await expect(stepHeading(page, 'days')).toBeVisible()
  await nextStep(page)
  await expect(stepHeading(page, 'branches')).toBeVisible()
  await expect(
    screen(page).getByRole('radio', { name: a.wizard.branches.all }),
  ).toBeChecked()
  await nextStep(page)

  // Step 5: how it will look, with the summary, then publish.
  await expect(stepHeading(page, 'preview')).toBeVisible()
  await expect(screen(page).getByText(a.preview.home)).toBeVisible()
  await expect(
    screen(page).getByRole('heading', {
      name: 'عرض نهاية الأسبوع',
      level: 4,
    }),
  ).toBeVisible()
  await expect(screen(page).getByText(posOffer.name).first()).toBeVisible()
  await button(page, a.wizard.publish).click()
  await expect(
    screen(page).getByText(
      fillIn(a.wizard.published, { title: 'عرض نهاية الأسبوع' }),
    ),
  ).toBeVisible()

  // The list shows it as running, for every branch, with two products.
  const row = offerRow(page, 'عرض نهاية الأسبوع')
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

test('an offer can be paused and resumed, edited, and deleted, each with a message and an undo, and the shop follows', async ({
  page,
  context,
}) => {
  await openOwnerOffers(page)
  await makeOffer(page, { titleAr: 'عرض الألبان', products: [dairyOne] })
  await expect(
    screen(page).getByText(
      fillIn(a.wizard.published, { title: 'عرض الألبان' }),
    ),
  ).toBeVisible()

  const { shop } = await openShop(context)
  await expect(offerBand(shop)).toContainText('عرض الألبان')

  // Pause it: it stays in the panel, marked "paused", with a message and an Undo, and leaves the
  // shop.
  await button(
    page,
    fillIn(a.offers.pauseLabel, { title: 'عرض الألبان' }),
  ).click()
  await expect(
    screen(page).getByText(fillIn(a.offers.paused, { title: 'عرض الألبان' })),
  ).toBeVisible()
  await expect(offerRow(page, 'عرض الألبان')).toContainText(
    a.offers.status.paused,
  )
  await shop.reload()
  await expect(shop.locator('main h1')).toBeVisible()
  await expect(offerBand(shop)).toHaveCount(0)

  // "Undo" puts it back.
  await button(page, a.offers.undo).click()
  await expect(offerRow(page, 'عرض الألبان')).toContainText(
    a.offers.status.running,
  )
  await shop.reload()
  await expect(offerBand(shop)).toContainText('عرض الألبان')

  // Edit it: all five steps are open at once. A new name and a second product, then publish.
  await button(
    page,
    fillIn(a.offers.editLabel, { title: 'عرض الألبان' }),
  ).click()
  await expect(
    screen(page).getByRole('heading', { name: a.wizard.editTitle, level: 2 }),
  ).toBeVisible()
  await expect(
    screen(page).getByLabel(a.wizard.name.title, { exact: true }),
  ).toHaveValue('عرض الألبان')
  await screen(page)
    .getByLabel(a.wizard.name.title, { exact: true })
    .fill('عرض الألبان الجديد')
  await stepButton(page, 2, a.wizard.steps.products).click()
  await expect(
    screen(page)
      .getByRole('list', { name: a.picker.listLabel })
      .getByText(dairyOne.name, { exact: true }),
  ).toBeVisible()
  await addProduct(page, dairyTwo)
  await stepButton(page, 5, a.wizard.steps.preview).click()
  await button(page, a.wizard.publish).click()
  await expect(offerRow(page, 'عرض الألبان الجديد')).toContainText(
    fillIn(a.offers.products, { count: 2 }),
  )
  await shop.reload()
  await expect(offerBand(shop)).toContainText('عرض الألبان الجديد')

  // Delete it, after a question: "No" keeps it.
  const title = 'عرض الألبان الجديد'
  await button(page, fillIn(a.offers.deleteLabel, { title })).click()
  await expect(
    screen(page)
      .getByText(fillIn(a.offers.confirmDelete, { title }), {
        exact: true,
      })
      .first(),
  ).toBeVisible()
  await button(page, a.offers.confirmNo).click()
  await expect(offerRow(page, title)).toBeVisible()
  await button(page, fillIn(a.offers.deleteLabel, { title })).click()
  await button(page, a.offers.confirmYes).click()
  await expect(
    screen(page).getByText(fillIn(a.offers.deleted, { title })),
  ).toBeVisible()
  await expect(screen(page).getByText(a.offers.emptyTitle)).toBeVisible()
  await shop.reload()
  await expect(shop.locator('main h1')).toBeVisible()
  await expect(offerBand(shop)).toHaveCount(0)

  // "Undo" brings the offer back with its texts, days and both products.
  await button(page, a.offers.undo).click()
  await expect(
    screen(page).getByText(fillIn(a.offers.restored, { title })),
  ).toBeVisible()
  await expect(offerRow(page, title)).toContainText(
    fillIn(a.offers.products, { count: 2 }),
  )
  await shop.reload()
  await expect(offerBand(shop)).toContainText(title)
})

test('an offer follows its days: one for the future waits, one in the past is over', async ({
  page,
  context,
}) => {
  await seedOffers(page, [
    seededOffer('عرض قادم', '2099-01-01', '2099-01-10'),
    seededOffer('عرض منتهٍ', '2020-01-01', '2020-01-10'),
  ])
  await openOwnerOffers(page)
  // Plain words: the day it starts and the day it ended, not "scheduled" and "ended".
  await expect(offerRow(page, 'عرض قادم')).toContainText(
    fillIn(a.offers.startsOn, {
      day: formatDayName('2099-01-01', t.dateLocale),
    }),
  )
  await expect(offerRow(page, 'عرض منتهٍ')).toContainText(
    fillIn(a.offers.endedOn, {
      day: formatDayName('2020-01-10', t.dateLocale),
    }),
  )
  // Running first, then scheduled, then ended.
  await makeOffer(page, { titleAr: 'عرض جار', days: 'todayOnly' })
  await expect(
    screen(page)
      .getByRole('list', { name: a.offers.listLabel })
      .getByRole('heading'),
  ).toHaveText(['عرض جار', 'عرض قادم', 'عرض منتهٍ'])

  const { shop } = await openShop(context)
  await expect(offerBand(shop).getByRole('heading', { level: 3 })).toHaveText([
    'عرض جار',
  ])
})

test('the calendar: shortcuts, two taps for the days, no days in the past', async ({
  page,
}) => {
  await openOwnerOffers(page)
  await button(page, a.offers.new).click()
  await fillName(page, 'عرض التقويم')
  await nextStep(page)
  // No products: the person may go on, and is told what the offer will look like.
  await expect(screen(page).getByText(a.wizard.products.none)).toBeVisible()
  await nextStep(page)
  await expect(stepHeading(page, 'days')).toBeVisible()

  // The shortcuts mark the one that fits.
  const shortcuts = screen(page).getByRole('group', {
    name: a.calendar.shortcuts,
  })
  await button(page, a.calendar.endOfMonth).click()
  await expect(
    shortcuts.getByRole('button', { name: a.calendar.endOfMonth }),
  ).toHaveAttribute('aria-pressed', 'true')
  await button(page, a.calendar.todayOnly).click()
  await expect(
    shortcuts.getByRole('button', { name: a.calendar.todayOnly }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(
    shortcuts.getByRole('button', { name: a.calendar.endOfMonth }),
  ).toHaveAttribute('aria-pressed', 'false')
  await button(page, a.calendar.endOfWeek).click()
  await expect(
    shortcuts.getByRole('button', { name: a.calendar.endOfWeek }),
  ).toHaveAttribute('aria-pressed', 'true')

  // The days before today cannot be chosen, and the calendar cannot go to an earlier month.
  const day = (number) =>
    screen(page).locator('[role="gridcell"] button', {
      hasText: new RegExp(`^${number}$`),
    })
  const saudiToday = new Date().toLocaleDateString('en-CA', {
    timeZone: 'Asia/Riyadh',
  })
  if (Number(saudiToday.slice(8)) > 1) await expect(day(1)).toBeDisabled()
  await expect(
    screen(page).getByRole('button', { name: a.calendar.previousMonth }),
  ).toBeDisabled()

  // Next month: tap the first day, then the last day.
  await screen(page).getByRole('button', { name: a.calendar.nextMonth }).click()
  await day(10).click()
  await expect(screen(page).getByText(a.calendar.pickLast)).toBeVisible()
  await day(20).click()
  await expect(screen(page).getByText(a.calendar.pickLast)).toHaveCount(0)
  await expect(day(10)).toHaveAttribute('aria-pressed', 'true')
  await expect(day(15)).toHaveAttribute('aria-pressed', 'true')
  await expect(day(21)).toHaveAttribute('aria-pressed', 'false')
  await nextStep(page)
  await nextStep(page)
  // The summary names the days; the offer starts next month, so it waits.
  await expect(
    screen(page).getByText(a.wizard.summary.days, { exact: true }),
  ).toBeVisible()
  await button(page, a.wizard.publish).click()
  // Publishing an offer that starts later says from which day customers will see it.
  await expect(
    screen(page).getByText(
      a.wizard.publishedLater
        .replace('{title}', 'عرض التقويم')
        .split('{day}')[0],
      { exact: false },
    ),
  ).toBeVisible()
  await expect(offerRow(page, 'عرض التقويم')).toContainText(
    a.offers.startsOn.replace('{day}', ''),
  )
})

test('each step is checked before the next, with a sentence that says what to do', async ({
  page,
}) => {
  test.skip(!onlyMahamid, 'every product is sold by Al Harazat too')
  await openOwnerOffers(page)
  await button(page, a.offers.new).click()

  // No name: the person stays on the first step.
  await nextStep(page)
  await expect(screen(page).getByText(a.wizard.errors.noTitle)).toBeVisible()
  await expect(stepHeading(page, 'name')).toBeVisible()
  await fillName(page, 'عرض الفروع')
  await nextStep(page)
  await expect(screen(page).getByText(a.wizard.errors.noTitle)).toHaveCount(0)

  // A product that Al Mahamid sells and Al Harazat does not.
  await addProduct(page, onlyMahamid)
  await nextStep(page)
  await nextStep(page)
  await expect(stepHeading(page, 'branches')).toBeVisible()

  // "Chosen branches" with none ticked.
  await screen(page)
    .getByRole('radio', { name: a.wizard.branches.chosen })
    .check()
  await nextStep(page)
  await expect(screen(page).getByText(a.wizard.errors.noBranch)).toBeVisible()

  // Nothing is said about unsold products before a branch is chosen.
  await expect(
    screen(page).getByText(fillIn(a.wizard.branches.unsold, { count: 1 })),
  ).toHaveCount(0)

  // Only Al Harazat: the product is not sold there, and the screen offers to remove it.
  await screen(page).getByRole('checkbox', { name: 'الحرازات' }).check()
  await expect(
    screen(page).getByText(fillIn(a.wizard.branches.unsold, { count: 1 })),
  ).toBeVisible()
  await nextStep(page)
  await expect(screen(page).getByText(a.wizard.errors.unsold)).toBeVisible()
  await expect(stepHeading(page, 'branches')).toBeVisible()
  await button(page, a.wizard.branches.removeUnsold).click()
  await expect(
    screen(page).getByText(fillIn(a.wizard.branches.unsold, { count: 1 })),
  ).toHaveCount(0)
  await nextStep(page)
  await expect(stepHeading(page, 'preview')).toBeVisible()

  // Leaving asks first, so a stray tap loses nothing.
  await button(page, a.wizard.leave).click()
  await expect(screen(page).getByText(a.wizard.leaveQuestion)).toBeVisible()
  await button(page, a.wizard.leaveNo).click()
  await expect(stepHeading(page, 'preview')).toBeVisible()
  await button(page, a.wizard.leave).click()
  await button(page, a.wizard.leaveYes).click()
  await expect(screen(page).getByText(a.offers.emptyTitle)).toBeVisible()
})

test('an offer for one branch shows only to that branch, and a manager can only make those', async ({
  page,
  context,
}) => {
  await openOwnerOffers(page)
  await makeOffer(page, { titleAr: 'عرض لكل الفروع' })
  await expect(
    screen(page).getByText(
      fillIn(a.wizard.published, { title: 'عرض لكل الفروع' }),
    ),
  ).toBeVisible()
  await page.getByRole('button', { name: a.header.signOut }).click()

  // The manager of Al Mahamid: the owner's offer is view only, and says why.
  await signIn(page, manager)
  await openScreen(page, 'offers')
  await expect(offerRow(page, 'عرض لكل الفروع')).toContainText(
    a.offers.readOnlyOwner,
  )
  await expect(
    screen(page).getByRole('button', {
      name: fillIn(a.offers.editLabel, { title: 'عرض لكل الفروع' }),
    }),
  ).toHaveCount(0)

  // Their own offer: no choice of branches, only a sentence that says which one.
  await button(page, a.offers.new).click()
  await fillName(page, 'عرض المحاميد فقط')
  await nextStep(page)
  await nextStep(page)
  await nextStep(page)
  await expect(screen(page).getByRole('radio')).toHaveCount(0)
  await expect(screen(page)).toContainText(
    fillIn(a.wizard.branches.own, { branch: 'المحاميد' }),
  )
  await nextStep(page)
  await button(page, a.wizard.publish).click()
  await expect(
    screen(page).getByText(
      fillIn(a.wizard.published, { title: 'عرض المحاميد فقط' }),
    ),
  ).toBeVisible()

  // Al Mahamid's visitors see both; Kilo 14's only the one for every branch.
  const mahamid = await openShop(context, { branchId: 'al-mahamid' })
  await expect(
    offerBand(mahamid.shop).getByRole('heading', { level: 3 }),
  ).toHaveText(['عرض لكل الفروع', 'عرض المحاميد فقط'])

  const kilo = await openShop(context, { branchId: 'kilo-14' })
  await expect(offerBand(kilo.shop)).toContainText('عرض لكل الفروع')
  await expect(offerBand(kilo.shop)).not.toContainText('عرض المحاميد فقط')
})

test('an offer saved without publishing stays hidden until it is turned on', async ({
  page,
  context,
}) => {
  await openOwnerOffers(page)
  await makeOffer(page, { titleAr: 'عرض مخفي', publish: false })
  await expect(
    screen(page).getByText(fillIn(a.wizard.savedHidden, { title: 'عرض مخفي' })),
  ).toBeVisible()
  await expect(offerRow(page, 'عرض مخفي')).toContainText(a.offers.status.paused)
  const { shop } = await openShop(context)
  await expect(shop.locator('main h1')).toBeVisible()
  await expect(offerBand(shop)).toHaveCount(0)

  await button(
    page,
    fillIn(a.offers.resumeLabel, { title: 'عرض مخفي' }),
  ).click()
  await expect(
    screen(page).getByText(fillIn(a.offers.resumed, { title: 'عرض مخفي' })),
  ).toBeVisible()
  await shop.reload()
  await expect(offerBand(shop)).toContainText('عرض مخفي')
})

test('English texts are optional: the shop in English shows the Arabic ones until they are written', async ({
  page,
  context,
}) => {
  await openOwnerOffers(page)
  await makeOffer(page, { titleAr: 'عرض بلا إنجليزي' })
  await makeOffer(page, {
    titleAr: 'عرض بإنجليزي',
    titleEn: 'Offer in English',
  })
  const { shop } = await openShop(context, { language: 'en' })
  await expect(offerBand(shop).getByRole('heading', { level: 3 })).toHaveText([
    'عرض بلا إنجليزي',
    'Offer in English',
  ])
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

// ── The product search ─────────────────────────────────────────────────────────────────────

test('the product search suggests from the second letter, with photo, name and price, and finds by spelling or by code', async ({
  page,
}) => {
  test.skip(!dairyOne || !dairyTwo, 'no dairy products')
  await openOwnerOffers(page)
  await button(page, a.offers.new).click()
  await fillName(page, 'عرض البحث')
  await nextStep(page)
  const search = screen(page).getByLabel(a.picker.label, { exact: true })
  const suggestions = screen(page).getByRole('list', {
    name: a.picker.suggestions,
  })

  // One letter: nothing yet, and the screen says how many letters.
  await search.fill(dairyOne.name.slice(0, 1))
  await expect(screen(page).getByText(a.picker.typeToSearch)).toBeVisible()
  await expect(suggestions).toHaveCount(0)

  // Two letters: suggestions, each with its picture, name and the branch's price, and a "+".
  await search.fill(dairyOne.name.slice(0, 2))
  await expect(suggestions).toBeVisible()
  const row = suggestions
    .getByRole('listitem')
    .filter({ hasText: dairyOne.name })
  await expect(row.first()).toContainText(
    formatPrice(dairyOne.price, t.currency),
  )
  await expect(row.first().locator('svg, img').first()).toBeVisible()

  // A different Arabic spelling finds the same product (ة = ه, ى = ي, أ إ آ = ا).
  const spelled = dairyOne.name
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[أإآ]/g, 'ا')
  await search.fill(spelled)
  await expect(
    screen(page).getByRole('button', {
      name: fillIn(a.picker.addLabel, { name: dairyOne.name }),
      exact: true,
    }),
  ).toBeVisible()

  // The POS code, typed with Arabic digits too.
  const arabicDigits = dairyTwo.id.replace(
    /\d/g,
    (digit) => '٠١٢٣٤٥٦٧٨٩'[digit],
  )
  await search.fill(dairyTwo.id)
  await expect(
    screen(page).getByRole('button', {
      name: fillIn(a.picker.addLabel, { name: dairyTwo.name }),
      exact: true,
    }),
  ).toBeVisible()
  await search.fill(arabicDigits)
  await expect(
    screen(page).getByRole('button', {
      name: fillIn(a.picker.addLabel, { name: dairyTwo.name }),
      exact: true,
    }),
  ).toBeVisible()

  // Nothing found: a sentence that says what to try.
  await search.fill('ققققق')
  await expect(screen(page).getByText(a.picker.none)).toBeVisible()
})

test('chosen products are cards: reorder with Up and Down, delete with an undo, and a product is added once', async ({
  page,
}) => {
  test.skip(!dairyOne || !dairyTwo || !dairyThree, 'no dairy products')
  await openOwnerOffers(page)
  await button(page, a.offers.new).click()
  await fillName(page, 'عرض الترتيب')
  await nextStep(page)
  await expect(screen(page).getByText(a.picker.chosenEmpty)).toBeVisible()
  await addProduct(page, dairyOne)
  await addProduct(page, dairyTwo)
  await addProduct(page, dairyThree)
  const list = screen(page).getByRole('list', { name: a.picker.listLabel })
  const names = () => list.getByRole('listitem').locator('p.font-bold bdi')
  await expect(names()).toHaveText([
    dairyOne.name,
    dairyTwo.name,
    dairyThree.name,
  ])

  // Third to the front, with the buttons (they are 44 px high or more).
  const up = (product) =>
    list.getByRole('button', {
      name: fillIn(a.picker.moveUp, { name: product.name }),
    })
  await up(dairyThree).click()
  await up(dairyThree).click()
  await expect(names()).toHaveText([
    dairyThree.name,
    dairyOne.name,
    dairyTwo.name,
  ])
  const box = await up(dairyOne).boundingBox()
  expect(box.height).toBeGreaterThanOrEqual(43.5)
  await expect(up(dairyThree)).toBeDisabled()
  await list
    .getByRole('button', {
      name: fillIn(a.picker.moveDown, { name: dairyThree.name }),
    })
    .click()
  await expect(names()).toHaveText([
    dairyOne.name,
    dairyThree.name,
    dairyTwo.name,
  ])

  // Delete one: a message and Undo, which puts it back where it was.
  await list
    .getByRole('button', {
      name: fillIn(a.picker.remove, { name: dairyThree.name }),
    })
    .click()
  await expect(names()).toHaveText([dairyOne.name, dairyTwo.name])
  await expect(
    screen(page).getByText(fillIn(a.picker.removed, { name: dairyThree.name })),
  ).toBeVisible()
  await button(page, a.picker.undo).click()
  await expect(names()).toHaveText([
    dairyOne.name,
    dairyThree.name,
    dairyTwo.name,
  ])

  // Already chosen: the suggestion says so and cannot be tapped again.
  await screen(page)
    .getByLabel(a.picker.label, { exact: true })
    .fill(dairyOne.name)
  await expect(
    screen(page).getByRole('button', {
      name: fillIn(a.picker.alreadyAdded, { name: dairyOne.name }),
      exact: true,
    }),
  ).toBeDisabled()
})

test('a pickup-only product can be in an offer, marked as such; a manager is only offered what their branch sells', async ({
  page,
}) => {
  test.skip(!pickupOnlyProduct || !notMahamid, 'no such products in the data')
  await openOwnerOffers(page)
  await button(page, a.offers.new).click()
  await fillName(page, 'عرض كراتين')
  await nextStep(page)
  await screen(page)
    .getByLabel(a.picker.label, { exact: true })
    .fill(pickupOnlyProduct.name)
  await expect(
    screen(page)
      .getByRole('list', { name: a.picker.suggestions })
      .getByText(a.picker.pickupOnly),
  ).toBeVisible()

  // The manager of Al Mahamid is not offered what only other branches sell.
  await page
    .getByRole('button', { name: a.header.signOut, exact: true })
    .click()
  await signIn(page, manager)
  await openScreen(page, 'offers')
  await button(page, a.offers.new).click()
  await fillName(page, 'عرض المحاميد')
  await nextStep(page)
  await screen(page)
    .getByLabel(a.picker.label, { exact: true })
    .fill(notMahamid.name)
  await expect(screen(page).getByText(a.picker.none)).toBeVisible()
})

// ── The picture ────────────────────────────────────────────────────────────────────────────

// A phone photo: a 2400 × 1600 JPEG with a made-up place (GPS) inside its metadata.
async function makePhotoWithPlace(page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 2400
    canvas.height = 1600
    const context = canvas.getContext('2d')
    context.fillStyle = '#3366aa'
    context.fillRect(0, 0, 2400, 1600)
    context.fillStyle = '#ffcc00'
    context.fillRect(200, 200, 800, 600)
    return canvas.toDataURL('image/jpeg', 0.9).split(',')[1]
  })
  const jpeg = Buffer.from(base64, 'base64')
  const metadata = Buffer.from('Exif\0\0GPS-SECRET-24.7136N-46.6753E')
  const length = Buffer.alloc(2)
  length.writeUInt16BE(metadata.length + 2)
  return Buffer.concat([
    jpeg.subarray(0, 2),
    Buffer.from([0xff, 0xe1]),
    length,
    metadata,
    jpeg.subarray(2),
  ])
}

async function storedPictures(page) {
  return page.evaluate(() =>
    JSON.parse(localStorage.getItem('bayariq-mock-images') ?? '{}'),
  )
}

test('an offer picture is made smaller, cut to 16 to 9, saved as WebP without the phone’s place, and shown in the preview and in the shop', async ({
  page,
  context,
}) => {
  await openOwnerOffers(page)
  await button(page, a.offers.new).click()
  await fillName(page, 'عرض بصورة')
  await expect(screen(page).getByText(a.image.none)).toBeVisible()
  await screen(page)
    .getByLabel(a.image.input, { exact: true })
    .setInputFiles({
      name: 'phone.jpg',
      mimeType: 'image/jpeg',
      buffer: await makePhotoWithPlace(page),
    })
  await expect(screen(page).getByText(a.image.ready)).toBeVisible()
  await expect(button(page, a.image.change)).toBeVisible()

  // What was uploaded: WebP, in the owner's folder, at most 1280 px wide, 16 to 9, and none of
  // the photo's hidden data.
  const pictures = await storedPictures(page)
  const [[path, dataUrl]] = Object.entries(pictures)
  expect(path).toMatch(/^all\/[\w-]+\.webp$/)
  expect(dataUrl).toMatch(/^data:image\/webp;base64,/)
  const bytes = Buffer.from(dataUrl.split(',')[1], 'base64')
  expect(bytes.subarray(0, 4).toString('latin1')).toBe('RIFF')
  expect(bytes.subarray(8, 12).toString('latin1')).toBe('WEBP')
  expect(bytes.toString('latin1')).not.toContain('GPS-SECRET')
  expect(bytes.toString('latin1')).not.toContain('Exif')
  expect(bytes.length).toBeLessThan(2 * 1024 * 1024)
  const size = await page.evaluate(
    (url) =>
      new Promise((resolve) => {
        const image = new Image()
        image.onload = () =>
          resolve({ width: image.naturalWidth, height: image.naturalHeight })
        image.src = url
      }),
    dataUrl,
  )
  expect(size.width).toBeLessThanOrEqual(1280)
  expect(Math.abs(size.width / size.height - 16 / 9)).toBeLessThan(0.02)

  // The preview shows it, and so does the shop once the offer is published.
  await nextStep(page)
  await nextStep(page)
  await nextStep(page)
  await nextStep(page)
  await expect(screen(page).locator('article img').first()).toHaveAttribute(
    'src',
    /^data:image\/webp/,
  )
  await button(page, a.wizard.publish).click()
  await expect(offerRow(page, 'عرض بصورة').locator('img')).toHaveAttribute(
    'src',
    /^data:image\/webp/,
  )
  const { shop } = await openShop(context)
  await expect(offerBand(shop).locator('img').first()).toHaveAttribute(
    'src',
    /^data:image\/webp/,
  )
})

test('the picture can be removed, a file that is not a picture is refused kindly, and a manager’s picture goes to their branch', async ({
  page,
}) => {
  await openPanel(page)
  await signIn(page, manager)
  await openScreen(page, 'offers')
  await button(page, a.offers.new).click()
  await fillName(page, 'عرض المحاميد')
  const input = screen(page).getByLabel(a.image.input, { exact: true })

  // Not a picture: a sentence that says what to do, and nothing is uploaded.
  await input.setInputFiles({
    name: 'list.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('not a picture'),
  })
  await expect(
    screen(page).getByText(a.errors.image_not_a_picture),
  ).toBeVisible()
  expect(Object.keys(await storedPictures(page))).toHaveLength(0)

  // A real picture: it goes into the manager's own folder.
  await input.setInputFiles({
    name: 'phone.jpg',
    mimeType: 'image/jpeg',
    buffer: await makePhotoWithPlace(page),
  })
  await expect(screen(page).getByText(a.image.ready)).toBeVisible()
  const [path] = Object.keys(await storedPictures(page))
  expect(path).toMatch(/^al-mahamid\//)

  // Remove it: the offer has no picture again.
  await button(page, a.image.remove).click()
  await expect(screen(page).getByText(a.image.removed)).toBeVisible()
  await expect(screen(page).getByText(a.image.none)).toBeVisible()
})

// ── Saudi time ─────────────────────────────────────────────────────────────────────────────

test.describe('a computer in another time zone', () => {
  // 01:00 UTC on 6 December is 04:00 in Riyadh (the 6th) and still the evening of the 5th in
  // Los Angeles.
  test.use({ timezoneId: 'America/Los_Angeles' })

  test('the panel and the shop use the Saudi date, not the computer’s', async ({
    page,
    context,
  }) => {
    await context.clock.setFixedTime(new Date('2026-12-06T01:00:00Z'))
    await seedOffers(page, [
      // Its last day was yesterday in Riyadh, but is still "today" in Los Angeles.
      seededOffer('عرض أمس', '2026-12-01', '2026-12-05'),
    ])
    await openOwnerOffers(page)
    await expect(offerRow(page, 'عرض أمس')).toContainText(
      fillIn(a.offers.endedOn, {
        day: formatDayName('2026-12-05', t.dateLocale),
      }),
    )

    // Its first day is today in Riyadh, but tomorrow in Los Angeles.
    await makeOffer(page, { titleAr: 'عرض اليوم', days: 'todayOnly' })
    await expect(offerRow(page, 'عرض اليوم')).toContainText(
      a.offers.status.running,
    )

    const { shop } = await openShop(context)
    await expect(offerBand(shop).getByRole('heading', { level: 3 })).toHaveText(
      ['عرض اليوم'],
    )
  })
})

// ── Featured products ──────────────────────────────────────────────────────────────────────

const savedMessage = fillIn(a.featured.saved, { branch: 'المحاميد' })

test('the featured list of a branch replaces the default one on its home page, in the order chosen', async ({
  page,
  context,
}) => {
  const errors = await openPanel(page)
  await signIn(page, owner)
  await openScreen(page, 'featured')
  await screen(page).locator('#featured-branch').selectOption(TEST_BRANCH)
  await expect(screen(page).getByText(a.featured.noChoice)).toBeVisible()
  // Nothing changed yet: nothing to save.
  await expect(screen(page).getByText(a.featured.nothingToSave)).toBeVisible()
  await expect(button(page, a.featured.save)).toBeDisabled()

  await addProduct(page, dairyOne)
  await addProduct(page, dairyTwo)
  await addProduct(page, dairyThree)
  await expect(screen(page).getByText(a.featured.unsaved)).toBeVisible()
  // The branch cannot be changed while something is not saved.
  await expect(screen(page).locator('#featured-branch')).toBeDisabled()
  // Move the third one up to the front.
  const moveUp = screen(page).getByRole('button', {
    name: fillIn(a.picker.moveUp, { name: dairyThree.name }),
  })
  await moveUp.click()
  await moveUp.click()
  await button(page, a.featured.save).click()
  await expect(screen(page).getByText(savedMessage)).toBeVisible()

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

  // Remove them all, after a question; saving an empty list brings the default one back.
  await button(page, a.featured.clear).click()
  await button(page, a.featured.confirmNo).click()
  await expect(
    screen(page).getByRole('list', { name: a.picker.listLabel }),
  ).toBeVisible()
  await button(page, a.featured.clear).click()
  await button(page, a.featured.confirmYes).click()
  await expect(screen(page).getByText(a.featured.cleared)).toBeVisible()
  await button(page, a.featured.save).click()
  await expect(screen(page).getByText(a.featured.savedDefault)).toBeVisible()
  await shop.reload()
  await expect(
    shop.locator('#featured-row article h3 bdi[lang="ar"]').first(),
  ).toHaveText(defaultFeatured[0].name)
  expect(errors).toEqual([])
  expect(shopErrors).toEqual([])
})

test('a saved featured list can be undone, and changes can be discarded', async ({
  page,
  context,
}) => {
  await openPanel(page)
  await signIn(page, owner)
  await openScreen(page, 'featured')
  await screen(page).locator('#featured-branch').selectOption(TEST_BRANCH)
  await addProduct(page, dairyOne)
  await button(page, a.featured.save).click()
  await expect(screen(page).getByText(savedMessage)).toBeVisible()
  const { shop } = await openShop(context)
  await expect(
    shop.locator('#featured-row article h3 bdi[lang="ar"]'),
  ).toHaveText([dairyOne.name])

  // Undo: the list before (none) is back, and the shop's default list with it.
  await button(page, a.featured.undo).click()
  await expect(screen(page).getByText(a.featured.undone)).toBeVisible()
  await shop.reload()
  await expect(
    shop.locator('#featured-row article h3 bdi[lang="ar"]').first(),
  ).toHaveText(defaultFeatured[0].name)

  // A change that is not saved can be thrown away.
  await addProduct(page, dairyTwo)
  await expect(screen(page).getByText(a.featured.unsaved)).toBeVisible()
  await button(page, a.featured.discard).click()
  await expect(
    screen(page).getByRole('list', { name: a.picker.listLabel }),
  ).toHaveCount(0)
  await expect(screen(page).getByText(a.featured.nothingToSave)).toBeVisible()
})

test('a manager features products for their own branch only, and a pickup-only product is not offered', async ({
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
  await button(page, a.featured.save).click()
  await expect(screen(page).getByText(savedMessage)).toBeVisible()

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
  await button(page, a.featured.save).click()
  await expect(screen(page).getByText(savedMessage)).toBeVisible()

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

// Every button, link, box and folded title on the screen is at least 44 px high and wide (the
// folded "English" line, the file input that is never shown, and text links inside a sentence
// are not counted).
async function smallTargets(page) {
  return screen(page)
    .locator(
      'button:visible, select:visible, input:visible:not([type="file"]):not([type="radio"]):not([type="checkbox"]), textarea:visible, summary:visible',
    )
    .evaluateAll((elements) =>
      elements
        .map((element) => {
          const box = element.getBoundingClientRect()
          return {
            name:
              element.getAttribute('aria-label') ||
              element.textContent.trim().slice(0, 40),
            width: Math.round(box.width),
            height: Math.round(box.height),
          }
        })
        .filter((item) => item.width < 43.5 || item.height < 43.5),
    )
}

test('on a phone: the five steps and the product search fit at 360 px, with big targets (screenshots)', async ({
  page,
}) => {
  test.skip(!dairyOne, 'no dairy product')
  const errors = await openOwnerOffers(page)
  await page.setViewportSize({ width: 360, height: 740 })
  const noSideways = async () =>
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0)

  await screen(page).getByRole('button', { name: a.offers.new }).click()
  await fillName(page, 'عرض الألبان', {
    detailsAr: 'خصومات على الألبان والمشروبات',
  })
  await noSideways()
  expect(await smallTargets(page)).toEqual([])
  await page.screenshot({
    path: 'screenshots/panel-offer-step1-name-ar-360.png',
    fullPage: true,
  })
  await nextStep(page)

  // The product search, with suggestions open.
  await screen(page)
    .getByLabel(a.picker.label, { exact: true })
    .fill(dairyOne.name.slice(0, 2))
  await expect(
    screen(page).getByRole('list', { name: a.picker.suggestions }),
  ).toBeVisible()
  await noSideways()
  await page.screenshot({ path: 'screenshots/panel-product-search-ar-360.png' })
  await addProduct(page, dairyOne)
  await addProduct(page, dairyTwo)
  await noSideways()
  expect(await smallTargets(page)).toEqual([])
  await page.screenshot({
    path: 'screenshots/panel-offer-step2-products-ar-360.png',
    fullPage: true,
  })
  await nextStep(page)

  await button(page, a.calendar.endOfWeek).click()
  await noSideways()
  expect(await smallTargets(page)).toEqual([])
  await page.screenshot({
    path: 'screenshots/panel-offer-step3-days-ar-360.png',
    fullPage: true,
  })
  await nextStep(page)

  await screen(page)
    .getByRole('radio', { name: a.wizard.branches.chosen })
    .check()
  await noSideways()
  await page.screenshot({
    path: 'screenshots/panel-offer-step4-branches-ar-360.png',
    fullPage: true,
  })
  await screen(page).getByRole('radio', { name: a.wizard.branches.all }).check()
  await nextStep(page)

  await expect(stepHeading(page, 'preview')).toBeVisible()
  await noSideways()
  expect(await smallTargets(page)).toEqual([])
  await page.screenshot({
    path: 'screenshots/panel-offer-step5-preview-ar-360.png',
    fullPage: true,
  })
  // The bottom of the screen as a phone shows it: Publish on its own line above the other two.
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
  await page.screenshot({
    path: 'screenshots/panel-offer-step5-publish-ar-360.png',
  })
  await button(page, a.wizard.publish).click()
  await expect(offerRow(page, 'عرض الألبان')).toBeVisible()
  await noSideways()
  expect(await smallTargets(page)).toEqual([])
  await page.screenshot({
    path: 'screenshots/panel-offers-list-ar-360.png',
    fullPage: true,
  })
  expect(errors).toEqual([])
})

test('the offer steps in English at 1280 px, then at 360 px in Arabic: no sideways scrolling', async ({
  page,
}) => {
  test.skip(!dairyOne, 'no dairy product')
  const errors = await openOwnerOffers(page, 'en')
  const en = admin.en
  await screen(page).getByRole('button', { name: en.offers.new }).click()
  await screen(page)
    .getByLabel(en.wizard.name.title, { exact: true })
    .fill('عرض الألبان')
  await screen(page)
    .getByRole('button', { name: en.wizard.next, exact: true })
    .click()
  await screen(page).getByLabel(en.picker.label).fill(dairyOne.name.slice(0, 2))
  await page.setViewportSize({ width: 1280, height: 900 })
  await page.screenshot({
    path: 'screenshots/admin-offers-en-1280.png',
    fullPage: true,
  })

  await page.setViewportSize({ width: 360, height: 740 })
  await page.getByRole('button', { name: texts.en.switchLanguage }).click()
  await expect(screen(page).getByLabel(a.picker.label)).toBeVisible()
  const overflow = await page.evaluate(
    () =>
      document.documentElement.scrollWidth -
      document.documentElement.clientWidth,
  )
  expect(overflow).toBeLessThanOrEqual(0)
  expect(errors).toEqual([])
})

// The room at the bottom of the screen, after scrolling all the way down: the lowest content
// against the top of the lowest bar on top of it (the panel's tab bar, the steps' action bar).
// Content below the top of a bar would be hidden behind it.
async function bottomRoom(page) {
  return page.evaluate(() => {
    window.scrollTo(0, document.documentElement.scrollHeight)
    const view = window.innerHeight
    const isShown = (element) => element.getClientRects().length > 0
    const bars = [...document.querySelectorAll('*')].filter((element) => {
      const { position } = getComputedStyle(element)
      if (position !== 'fixed' && position !== 'sticky') return false
      const box = element.getBoundingClientRect()
      return isShown(element) && box.height > 0 && box.bottom > view - 2
    })
    const main = [...document.querySelectorAll('main')].find(isShown)
    const content = [...main.querySelectorAll('*')].filter((element) => {
      const { position, visibility } = getComputedStyle(element)
      if (position === 'absolute' || position === 'fixed') return false
      if (visibility === 'hidden' || !isShown(element)) return false
      // What a closed "details" folds away is not on the page, though the browser still sizes it.
      const folded = element.closest('details:not([open])')
      if (folded && !element.closest('summary')) return false
      return !bars.some((bar) => bar.contains(element))
    })
    const lowest = Math.max(
      ...content.map((element) => element.getBoundingClientRect().bottom),
    )
    const lowestElement = content.find(
      (element) => element.getBoundingClientRect().bottom === lowest,
    )
    const barTop = Math.min(
      view,
      ...bars.map((bar) => bar.getBoundingClientRect().top),
    )
    return {
      lowest,
      lowestElement: lowestElement.outerHTML.slice(0, 200),
      barTop,
      scrolledToEnd:
        Math.abs(
          window.scrollY + view - document.documentElement.scrollHeight,
        ) < 2,
    }
  })
}

test('at 360 x 740 the last thing of every screen and every offer step can be scrolled into view, not covered by a bar', async ({
  page,
}) => {
  test.skip(!dairyOne, 'no dairy product')
  await seedOffers(page, [
    seededOffer('عرض أول', '2099-01-01', '2099-01-10'),
    seededOffer('عرض ثانٍ', '2099-02-01', '2099-02-10'),
    seededOffer('عرض ثالث', '2020-01-01', '2020-01-10'),
  ])
  await openPanel(page)
  await page.setViewportSize({ width: 360, height: 740 })
  await signIn(page, owner)
  const nav = page.getByRole('navigation', { name: a.nav.label })

  // Each screen of the panel, with the bottom bar over it.
  for (const name of ['orders', 'offers', 'featured', 'products', 'settings']) {
    await openScreen(page, name)
    const room = await bottomRoom(page)
    expect(room.scrolledToEnd, name).toBe(true)
    expect(room.lowest, name + room.lowestElement).toBeLessThanOrEqual(
      room.barTop,
    )
  }

  // The steps of an offer: the bottom bar goes away, the action bar stays, and the last thing of
  // each step is above it.
  await openScreen(page, 'offers')
  await expect(nav).toBeVisible()
  await button(page, a.offers.new).click()
  await expect(nav).toBeHidden()
  const checkStep = async (name) => {
    await expect(stepHeading(page, name)).toBeVisible()
    const room = await bottomRoom(page)
    expect(room.scrolledToEnd, name).toBe(true)
    expect(room.lowest, name).toBeLessThanOrEqual(room.barTop)
  }
  await checkStep('name')
  await fillName(page, 'عرض الفحص')
  await nextStep(page)
  await addProduct(page, dairyOne)
  await addProduct(page, dairyTwo)
  await addProduct(page, dairyThree)
  await checkStep('products')
  await nextStep(page)
  await checkStep('days')
  await nextStep(page)
  // All four branches are on the page (a manager must not think there are only two).
  await screen(page)
    .getByRole('radio', { name: a.wizard.branches.chosen })
    .check()
  await checkStep('branches')
  await expect(screen(page).getByRole('checkbox')).toHaveCount(4)
  await expect(
    screen(page).getByRole('checkbox', { name: 'الحرازات' }),
  ).toBeInViewport()
  await screen(page).getByRole('radio', { name: a.wizard.branches.all }).check()
  await nextStep(page)
  await checkStep('preview')
  await expect(button(page, a.wizard.publish)).toBeInViewport()

  // Leaving with changes asks first; afterwards the bottom bar is back.
  await button(page, a.wizard.leave).click()
  await button(page, a.wizard.leaveYes).click()
  await expect(nav).toBeVisible()
})
