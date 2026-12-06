// Products in the panel (Stage E of docs/admin-plan.md): hiding and showing a product per branch,
// and the price review (an owner's answers), both applied by the shop at runtime. The panel and
// the shop are two tabs of one browser, which share their data through localStorage like two
// computers share the database.
import { readFileSync } from 'node:fs'
import { MOCK_ACCOUNTS } from '../src/lib/backend/mockAccounts.js'
import { reviewQueue } from '../src/lib/productReview.js'
import { fillIn } from '../src/lib/text.js'
import {
  TEST_BRANCH,
  categories,
  chooseBranch,
  openSite,
  allCategoryProducts,
  texts,
} from './helpers.js'
import {
  admin,
  openPanel,
  openScreen,
  signIn,
  smallTargets,
} from './panelHelpers.js'
import { expect, test } from './test.js'

test.use({ timezoneId: 'Asia/Riyadh' })

const a = admin.ar
const p = a.products
const t = texts.ar
const [owner, manager] = MOCK_ACCOUNTS

// ── The data the tests choose from ─────────────────────────────────────────────────────────
const everyProduct = categories.flatMap(({ id }) => allCategoryProducts(id))
const nameCount = new Map()
for (const product of everyProduct) {
  nameCount.set(product.name, (nameCount.get(product.name) ?? 0) + 1)
}
// A name no other product shares or contains, so a card or a switch is found by it alone.
const isDistinct = (product) =>
  nameCount.get(product.name) === 1 &&
  !everyProduct.some(
    (other) => other !== product && other.name.includes(product.name),
  )
const soldHere = (product) => product.prices[TEST_BRANCH] !== undefined
const queue = reviewQueue(everyProduct, {})
const reviewIds = JSON.parse(
  readFileSync(new URL('../public/data/review.json', import.meta.url), 'utf8'),
).ids

// A product with no question that Al Mahamid and another branch sell.
const plainProduct = everyProduct.find(
  (product) =>
    !product.review &&
    isDistinct(product) &&
    !product.pickupOnly &&
    soldHere(product) &&
    Object.keys(product.prices).length > 1,
)
const firstOf = (question, group) =>
  queue
    .filter(
      (entry) =>
        entry.question === question &&
        (!group || entry.group === group) &&
        isDistinct(entry.product),
    )
    .map((entry) => entry.product)
// The first questions of the queue are on the first page (20 cards), so tests need no "show more".
const [priceOne, priceTwo, priceThree] = firstOf('price')
const [cartonOne, cartonTwo] = firstOf('cartonCount', 'important')
// An optional carton question stays on the site with the safe default (the count kept).
const [optionalCarton] = firstOf('cartonCount', 'optional')
// A pack that is pickup only just because of its kept count: "one piece" lifts it.
const packFromCount = queue
  .map((entry) => entry.product)
  .find((product) => product.review.pickupFromCount && isDistinct(product))

// ── Helpers ────────────────────────────────────────────────────────────────────────────────

function screen(page) {
  return page.locator('main:visible')
}

function tab(page, name) {
  return screen(page).getByRole('button', { name, exact: false })
}

async function openProducts(page, account, language = 'ar') {
  const errors = await openPanel(page, language)
  await signIn(page, account, language)
  await openScreen(page, 'products', language)
  return errors
}

async function search(page, product) {
  await screen(page).getByLabel(p.search.label).fill(product.id)
}

function resultCard(page, product) {
  return screen(page)
    .getByRole('list', { name: p.search.results })
    .getByRole('listitem')
    .filter({ hasText: product.name })
    .first()
}

// The switch of one product in one branch ("المحاميد"), or in "your branch" for a manager.
function visibilitySwitch(page, product, branchName) {
  const label = branchName
    ? fillIn(p.switch.label, {
        name: product.name,
        branch: branchName,
        state: '(.+)',
      })
    : fillIn(p.switch.ownLabel, { name: product.name, state: '(.+)' })
  const pattern = new RegExp(
    `^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\(\\.\\+\\)', '.+')}$`,
  )
  return screen(page).getByRole('switch', { name: pattern })
}

async function openShop(context, product, { branchId = TEST_BRANCH } = {}) {
  const shop = await context.newPage()
  await chooseBranch(shop, 'delivery', branchId)
  const errors = await openSite(
    shop,
    'ar',
    `./#/product/${product.id}?category=${product.category}`,
  )
  return { shop, errors }
}

// What the shop's product page says: the name (shown), "not in this branch", or "not found".
function shownName(shop, name) {
  return shop.getByRole('heading', { name, level: 1 })
}

const REVIEW_QUESTION_TEXT = {
  price: p.review.question.price,
  cartonCount: p.review.question.cartonCount,
}

function reviewCard(page, product) {
  return screen(page)
    .getByRole('list', { name: p.review.listLabel })
    .getByRole('listitem')
    .filter({ hasText: product.name })
    .first()
}

// The questions show 20 at a time: presses "show more" until this product's card is there.
async function revealCard(page, product) {
  const more = screen(page).getByRole('button', {
    name: new RegExp(fillIn(p.review.showMore, { count: '[0-9]+' })),
  })
  while ((await reviewCard(page, product).count()) === 0) await more.click()
  await reviewCard(page, product).scrollIntoViewIfNeeded()
}

function answerButton(page, product, answer) {
  return screen(page).getByRole('button', {
    name: fillIn(p.review.answerLabel, {
      answer: p.review.answers[answer],
      name: product.name,
    }),
  })
}

// ── Hiding and showing ─────────────────────────────────────────────────────────────────────

test('a manager hides a product in their branch and shows it again, and the shop follows', async ({
  page,
  context,
}) => {
  test.skip(!plainProduct, 'no product sold in two branches')
  const errors = await openProducts(page, manager)
  // A manager has no price review.
  await expect(tab(page, 'مراجعة الأسعار')).toHaveCount(0)
  await expect(
    screen(page).getByText(p.search.typeToSearch, { exact: true }),
  ).toBeVisible()

  // Search by the product's number: one product, one switch ("in your branch"), shown.
  await search(page, plainProduct)
  await expect(resultCard(page, plainProduct)).toBeVisible()
  const toggle = visibilitySwitch(page, plainProduct)
  await expect(toggle).toHaveCount(1)
  await expect(toggle).toHaveAttribute('aria-checked', 'true')
  await expect(toggle).toContainText(p.switch.shown)

  const { shop } = await openShop(context, plainProduct)
  await expect(shownName(shop, plainProduct.name)).toBeVisible()

  // Hide it: a clear message, the switch says "hidden", and the shop no longer sells it here.
  await toggle.click()
  await expect(
    screen(page).getByText(
      fillIn(p.done.hidden, { name: plainProduct.name, branch: 'المحاميد' }),
    ),
  ).toBeVisible()
  await expect(toggle).toHaveAttribute('aria-checked', 'false')
  await expect(toggle).toContainText(p.switch.hidden)
  await expect(tab(page, fillIn(p.tabs.hidden, { count: 1 }))).toBeVisible()
  await shop.reload()
  await expect(shop.getByText(t.productPage.unavailable.title)).toBeVisible()

  // The hidden list has it, with a button to show it again, and that works too.
  await tab(page, fillIn(p.tabs.hidden, { count: 1 })).click()
  const row = screen(page)
    .getByRole('list', { name: p.hiddenList.title })
    .getByRole('listitem')
    .filter({ hasText: plainProduct.name })
  await expect(row).toContainText(
    fillIn(p.hiddenList.branchLine, { branch: 'المحاميد' }),
  )
  await row
    .getByRole('button', {
      name: fillIn(p.hiddenList.showLabel, {
        name: plainProduct.name,
        branch: 'المحاميد',
      }),
    })
    .click()
  await expect(
    screen(page).getByText(p.hiddenList.emptyTitle, { exact: true }),
  ).toBeVisible()
  await expect(
    screen(page).getByText(
      fillIn(p.done.shown, { name: plainProduct.name, branch: 'المحاميد' }),
    ),
  ).toBeVisible()
  await shop.reload()
  await expect(shownName(shop, plainProduct.name)).toBeVisible()
  expect(errors).toEqual([])
})

test('an undo brings a hidden product back at once, and a hidden product stays hidden after a reload', async ({
  page,
  context,
}) => {
  test.skip(!plainProduct, 'no product sold in two branches')
  await openProducts(page, manager)
  await search(page, plainProduct)
  await visibilitySwitch(page, plainProduct).click()
  await expect(
    screen(page).getByText(
      fillIn(p.done.hidden, { name: plainProduct.name, branch: 'المحاميد' }),
    ),
  ).toBeVisible()
  await screen(page).getByRole('button', { name: p.undo }).click()
  await expect(visibilitySwitch(page, plainProduct)).toHaveAttribute(
    'aria-checked',
    'true',
  )

  // Hide again, reload the panel: still hidden (kept by its code, not by the page).
  await visibilitySwitch(page, plainProduct).click()
  await expect(
    screen(page).getByText(
      fillIn(p.done.hidden, { name: plainProduct.name, branch: 'المحاميد' }),
    ),
  ).toBeVisible()
  await page.reload()
  await openScreen(page, 'products')
  await expect(tab(page, fillIn(p.tabs.hidden, { count: 1 }))).toBeVisible()
  const { shop } = await openShop(context, plainProduct)
  await expect(shop.getByText(t.productPage.unavailable.title)).toBeVisible()
})

test('an owner has a switch for every branch that sells the product, and hides it in one only', async ({
  page,
  context,
}) => {
  test.skip(!plainProduct, 'no product sold in two branches')
  const names = {
    'al-mahamid': 'المحاميد',
    'kilo-14': 'كيلو 14',
    'al-hamdaniyah': 'الحمدانية',
    'al-harazat': 'الحرازات',
  }
  const sellers = Object.keys(plainProduct.prices)
  await openProducts(page, owner)
  await search(page, plainProduct)
  await expect(resultCard(page, plainProduct).getByRole('switch')).toHaveCount(
    sellers.length,
  )
  const other = sellers.find((id) => id !== TEST_BRANCH)
  await visibilitySwitch(page, plainProduct, names[other]).click()
  await expect(
    screen(page).getByText(
      fillIn(p.done.hidden, {
        name: plainProduct.name,
        branch: names[other],
      }),
    ),
  ).toBeVisible()

  // That branch's customers lose it; Al Mahamid's still have it.
  const hiddenShop = await openShop(context, plainProduct, { branchId: other })
  await expect(
    hiddenShop.shop.getByText(t.productPage.unavailable.title),
  ).toBeVisible()
  const otherShop = await openShop(context, plainProduct)
  await expect(shownName(otherShop.shop, plainProduct.name)).toBeVisible()
})

test('a product a branch hides is not offered when making an offer for that branch', async ({
  page,
}) => {
  test.skip(!plainProduct, 'no product sold in two branches')
  await openProducts(page, manager)
  await search(page, plainProduct)
  await visibilitySwitch(page, plainProduct).click()
  await expect(visibilitySwitch(page, plainProduct)).toHaveAttribute(
    'aria-checked',
    'false',
  )
  // The offers screen loads its own copy of the products when it first opens.
  await openScreen(page, 'offers')
  await screen(page).getByRole('button', { name: a.offers.new }).click()
  await screen(page)
    .getByLabel(a.wizard.name.title, { exact: true })
    .fill('عرض اختبار')
  await screen(page)
    .getByRole('button', { name: a.wizard.next, exact: true })
    .click()
  await screen(page)
    .getByLabel(a.picker.label, { exact: true })
    .fill(plainProduct.id)
  await expect(screen(page).getByText(a.picker.none)).toBeVisible()
})

// ── The price review ───────────────────────────────────────────────────────────────────────

test('the data holds questions for owners, and the shop hides a price nobody has approved', async ({
  context,
}) => {
  test.skip(
    !priceOne || !cartonOne || !optionalCarton,
    'no review questions in the data',
  )
  expect(reviewIds.length).toBe(queue.length)
  // A flagged price is in the files but not on the site.
  const { shop } = await openShop(context, priceOne)
  await expect(shop.getByText(t.notFound.title)).toBeVisible()
  // A carton question never hides the product: an important one whose price leans to one piece is
  // shown as one piece while it waits.
  const carton = await openShop(context, cartonOne)
  await expect(shownName(carton.shop, cartonOne.name)).toBeVisible()
  if (cartonOne.review.shownAs === 'onePiece') {
    expect(cartonOne.name).toBe(cartonOne.review.onePieceName)
  }
  // An optional one is on the site as it is, with its count, and can be ordered.
  const optional = await openShop(context, optionalCarton)
  await expect(shownName(optional.shop, optionalCarton.name)).toBeVisible()
})

test('"one piece" for a pack made pickup only by its count lets it be delivered', async ({
  page,
  context,
}) => {
  test.skip(!packFromCount, 'no such pack in the data')
  const pickupText = t.products.pickupOnly
  await openProducts(page, owner)
  await tab(page, fillIn(p.tabs.review, { count: queue.length })).click()
  await revealCard(page, packFromCount)
  // "Whole pack" keeps pickup only.
  await answerButton(page, packFromCount, 'wholePack').click()
  const whole = await openShop(context, packFromCount, { branchId: 'kilo-14' })
  await expect(shownName(whole.shop, packFromCount.name)).toBeVisible()
  await expect(whole.shop.getByText(pickupText).first()).toBeVisible()
  // Undo, then "one piece": the name loses the count and the pickup-only mark goes.
  await screen(page).getByRole('button', { name: p.undo }).click()
  await revealCard(page, packFromCount)
  await answerButton(page, packFromCount, 'onePiece').click()
  await expect(
    screen(page).getByText(
      fillIn(p.review.saved.onePiece, {
        name: packFromCount.review.onePieceName,
      }),
    ),
  ).toBeVisible()
  const piece = await openShop(context, packFromCount, { branchId: 'kilo-14' })
  await expect(
    shownName(piece.shop, packFromCount.review.onePieceName),
  ).toBeVisible()
  await expect(piece.shop.getByText(pickupText)).toHaveCount(0)
})

test('an owner answers the price review: correct, hide, fix the name, one piece or the whole pack, and the shop follows', async ({
  page,
  context,
}) => {
  test.skip(
    !priceOne || !priceTwo || !priceThree || !cartonOne || !cartonTwo,
    'no review questions in the data',
  )
  const errors = await openProducts(page, owner)
  // The counter on the tab bar says how many questions wait.
  const productsTab = page
    .getByRole('navigation', { name: a.nav.label })
    .getByRole('button', { name: a.nav.products, exact: true })
  await expect(productsTab).toHaveAccessibleDescription(
    fillIn(a.nav.waiting, { count: reviewIds.length }),
  )

  await tab(page, fillIn(p.tabs.review, { count: queue.length })).click()
  await expect(
    screen(page).getByRole('heading', { name: p.review.title, level: 2 }),
  ).toBeVisible()
  // The important questions come first: prices that look wrong, then cartons; the ones that can
  // wait come last.
  const importantCount = queue.filter((e) => e.group === 'important').length
  await expect(
    screen(page).getByRole('heading', {
      name: fillIn(p.review.important, { count: importantCount }),
      level: 3,
    }),
  ).toBeVisible()
  const firstCard = screen(page)
    .getByRole('list', { name: p.review.listLabel })
    .getByRole('listitem')
    .first()
  await expect(firstCard).toContainText(p.review.question.price)
  await expect(firstCard).toContainText(queue[0].product.name)

  // A price that is right: the card leaves, a message says so, the counter drops, the shop sells it.
  await expect(reviewCard(page, priceOne)).toContainText(
    REVIEW_QUESTION_TEXT.price,
  )
  await answerButton(page, priceOne, 'correct').click()
  await expect(
    screen(page).getByText(
      fillIn(p.review.saved.approved, { name: priceOne.name }),
    ),
  ).toBeVisible()
  await expect(reviewCard(page, priceOne)).toHaveCount(0)
  await expect(productsTab).toHaveAccessibleDescription(
    fillIn(a.nav.waiting, { count: reviewIds.length - 1 }),
  )
  const { shop } = await openShop(context, priceOne)
  await expect(shownName(shop, priceOne.name)).toBeVisible()

  // Undo: the question is back, and the shop hides the price again.
  await screen(page).getByRole('button', { name: p.undo }).click()
  await expect(screen(page).getByText(p.review.undone)).toBeVisible()
  await expect(reviewCard(page, priceOne)).toBeVisible()
  await shop.reload()
  await expect(shop.getByText(t.notFound.title)).toBeVisible()

  // Hide: it leaves the list and stays off the site.
  await answerButton(page, priceTwo, 'hide').click()
  await expect(
    screen(page).getByText(
      fillIn(p.review.saved.hidden, { name: priceTwo.name }),
    ),
  ).toBeVisible()
  await expect(reviewCard(page, priceTwo)).toHaveCount(0)
  const hiddenShop = await openShop(context, priceTwo)
  await expect(hiddenShop.shop.getByText(t.notFound.title)).toBeVisible()

  // Fix the name: the field opens, an empty name is refused, then the shop shows the new name.
  await answerButton(page, priceThree, 'rename').click()
  const field = screen(page).getByLabel(p.review.nameLabel)
  await field.fill('   ')
  await screen(page).getByRole('button', { name: p.review.nameSave }).click()
  await expect(
    screen(page).getByText(a.errors.invalid_review_name),
  ).toBeVisible()
  await field.fill('اسم جديد للاختبار')
  await screen(page).getByRole('button', { name: p.review.nameSave }).click()
  await expect(
    screen(page).getByText(
      fillIn(p.review.saved.fixed, { name: 'اسم جديد للاختبار' }),
    ),
  ).toBeVisible()
  const renamedShop = await openShop(context, priceThree)
  await expect(shownName(renamedShop.shop, 'اسم جديد للاختبار')).toBeVisible()

  // A carton count: "one piece" shows the name without the count, "whole pack" keeps it (or puts
  // it back, for one shown as one piece while it waited).
  await revealCard(page, cartonOne)
  await expect(reviewCard(page, cartonOne)).toContainText(
    p.review.question.cartonCount,
  )
  await answerButton(page, cartonOne, 'onePiece').click()
  await expect(
    screen(page).getByText(
      fillIn(p.review.saved.onePiece, {
        name: cartonOne.review.onePieceName,
      }),
    ),
  ).toBeVisible()
  const pieceShop = await openShop(context, cartonOne)
  await expect(
    shownName(pieceShop.shop, cartonOne.review.onePieceName),
  ).toBeVisible()

  await revealCard(page, cartonTwo)
  const packName = cartonTwo.review.wholePackName ?? cartonTwo.name
  await answerButton(page, cartonTwo, 'wholePack').click()
  await expect(
    screen(page).getByText(
      fillIn(p.review.saved.wholePack, { name: packName }),
    ),
  ).toBeVisible()
  await expect(reviewCard(page, cartonTwo)).toHaveCount(0)
  const packShop = await openShop(context, cartonTwo)
  await expect(shownName(packShop.shop, packName)).toBeVisible()

  // Answered questions are gone from the list for good: a reload still shows the smaller list.
  const left = queue.length - 5
  await page.reload()
  await openScreen(page, 'products')
  await tab(page, fillIn(p.tabs.review, { count: left + 1 })).click()
  expect(errors).toEqual([])
})

// ── On a phone ─────────────────────────────────────────────────────────────────────────────

test('on a phone: the search with its switches, the hidden list and the price review fit at 360 px with big targets (screenshots)', async ({
  page,
}) => {
  test.skip(!plainProduct || !priceOne, 'no data to show')
  const errors = await openProducts(page, owner)
  await page.setViewportSize({ width: 360, height: 740 })
  const noSideways = async () =>
    expect(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth,
      ),
    ).toBeLessThanOrEqual(0)

  await search(page, plainProduct)
  await expect(resultCard(page, plainProduct)).toBeVisible()
  const names = {
    'al-mahamid': 'المحاميد',
    'kilo-14': 'كيلو 14',
    'al-hamdaniyah': 'الحمدانية',
    'al-harazat': 'الحرازات',
  }
  const other = Object.keys(plainProduct.prices).find(
    (id) => id !== TEST_BRANCH,
  )
  await visibilitySwitch(page, plainProduct, names[other]).click()
  await expect(
    screen(page).getByText(
      fillIn(p.done.hidden, { name: plainProduct.name, branch: names[other] }),
    ),
  ).toBeVisible()
  await noSideways()
  expect(await smallTargets(page)).toEqual([])
  await page.screenshot({
    path: 'screenshots/panel-products-search-ar-360.png',
  })

  await tab(page, fillIn(p.tabs.hidden, { count: 1 })).click()
  await noSideways()
  expect(await smallTargets(page)).toEqual([])
  await page.screenshot({
    path: 'screenshots/panel-products-hidden-ar-360.png',
  })

  await tab(page, fillIn(p.tabs.review, { count: queue.length })).click()
  await expect(reviewCard(page, priceOne)).toBeVisible()
  await noSideways()
  expect(await smallTargets(page)).toEqual([])
  await page.screenshot({ path: 'screenshots/panel-price-review-ar-360.png' })
  await answerButton(page, priceOne, 'rename').click()
  await noSideways()
  expect(await smallTargets(page)).toEqual([])
  await page.screenshot({
    path: 'screenshots/panel-price-review-rename-ar-360.png',
  })
  // A carton question, with its three answers.
  await revealCard(page, cartonOne)
  await page.screenshot({
    path: 'screenshots/panel-price-review-carton-ar-360.png',
  })
  expect(errors).toEqual([])
})

test('the Products screen in English at 1280 px', async ({ page }) => {
  test.skip(!plainProduct, 'no data to show')
  const errors = await openProducts(page, owner, 'en')
  await page.setViewportSize({ width: 1280, height: 900 })
  await screen(page)
    .getByLabel(admin.en.products.search.label)
    .fill(plainProduct.id)
  await expect(
    screen(page).getByRole('list', { name: admin.en.products.search.results }),
  ).toBeVisible()
  await page.screenshot({ path: 'screenshots/admin-products-en-1280.png' })
  expect(errors).toEqual([])
})
