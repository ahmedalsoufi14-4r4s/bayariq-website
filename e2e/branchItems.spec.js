import { formatPrice } from '../src/lib/price.js'
import { categoryHash, productHash } from '../src/lib/routes.js'
import { fillIn } from '../src/lib/text.js'
import {
  branchLabel,
  catalog,
  chooseBranch,
  fillCart,
  openSite,
  rawCategoryProducts,
  store,
  texts,
  waitForProducts,
} from './helpers.js'
import { expect, test } from './test.js'

// Each branch shows only what it has in stock, at its own price (data-source/branches/).

const t = texts.ar
const dairy = rawCategoryProducts('dairy')
const find = (id) => dairy.find((product) => product.id === id)
// Almarai fresh milk 2.85 L: 16.50 in Kilo 14, Al Hamdaniyah and Al Harazat, not in Al Mahamid.
const almarai = find('1030757')
// Nido 1800 g: 69 in three branches, 72 in Al Harazat.
const nido = find('1030021')
const branch = (id) => store.branches.find((item) => item.id === id)

function branchBarButton(page) {
  return page.locator('header + div').getByRole('button').first()
}

// Changes the branch in the chooser (opened from the bar under the header), keeping pickup.
async function switchBranch(page, id) {
  await branchBarButton(page).click()
  const dialog = page.getByRole('dialog', { name: t.chooser.title })
  await dialog.getByRole('radio', { name: t.chooser.pickup }).check()
  await dialog
    .getByRole('radio', { name: new RegExp(branchLabel(branch(id))) })
    .check()
  await dialog.getByRole('button', { name: t.chooser.confirm }).click()
  await expect(dialog).toBeHidden()
}

test('the product page shows the price of the chosen branch, with 15% VAT, and follows a change of branch', async ({
  page,
}) => {
  expect(nido.prices).toMatchObject({ 'kilo-14': 69, 'al-harazat': 72 })
  await chooseBranch(page, 'pickup', 'kilo-14')
  await openSite(page, 'ar', `./${productHash(nido)}`)
  const details = page.locator('main')
  await expect(
    details.getByText(formatPrice(69, t.currency)).first(),
  ).toBeVisible()
  await expect(
    details.getByText('السعر شامل ضريبة القيمة المضافة 15%.'),
  ).toBeVisible()

  await switchBranch(page, 'al-harazat')
  await expect(
    details.getByText(formatPrice(72, t.currency)).first(),
  ).toBeVisible()
})

test('a product the chosen branch does not sell says so, and lists the branches that have it', async ({
  page,
}) => {
  expect(almarai.prices['al-mahamid']).toBeUndefined()
  await openSite(page, 'ar', `./${productHash(almarai)}`)
  const main = page.locator('main')
  await expect(main.getByText('غير متوفر في هذا الفرع')).toBeVisible()
  for (const id of ['kilo-14', 'al-hamdaniyah', 'al-harazat']) {
    await expect(
      main.locator('li').filter({ hasText: branchLabel(branch(id)) }),
    ).toContainText(formatPrice(16.5, t.currency))
  }
  await expect(
    main.getByRole('button', { name: t.cart.add, exact: true }),
  ).toHaveCount(0)

  // Changing the branch from there makes it available.
  await main
    .getByRole('button', { name: t.productPage.unavailable.change })
    .click()
  const dialog = page.getByRole('dialog', { name: t.chooser.title })
  await dialog
    .getByRole('radio', { name: new RegExp(branchLabel(branch('kilo-14'))) })
    .check()
  await dialog.getByRole('button', { name: t.chooser.confirm }).click()
  await expect(
    main.getByRole('button', { name: t.cart.add, exact: true }),
  ).toBeVisible()
})

test('a category and the search only show what the chosen branch sells', async ({
  page,
}) => {
  const counts = catalog.categories.find((c) => c.id === 'dairy').counts
  await openSite(page, 'ar', `./${categoryHash('dairy')}`)
  await waitForProducts(page)
  await expect(page.locator('main')).toContainText(
    fillIn(t.listing.count, { count: counts['al-mahamid'] }),
  )
  await expect(
    page.getByRole('heading', { name: almarai.name, exact: true }),
  ).toHaveCount(0)

  await page.getByRole('combobox', { name: t.search.label }).fill('نيدو بودرة')
  const suggestions = page.getByRole('listbox', { name: t.search.suggestions })
  await expect(suggestions.getByRole('option').first()).toBeVisible()
  await page.getByRole('combobox', { name: t.search.label }).fill(almarai.name)
  await expect(
    suggestions.getByText(almarai.name, { exact: true }),
  ).toHaveCount(0)

  await switchBranch(page, 'kilo-14')
  await expect(page.locator('main')).toContainText(
    fillIn(t.listing.count, { count: counts['kilo-14'] }),
  )
})

test('a product sold by the kilo shows its price per kilo', async ({
  page,
}) => {
  const halawa = find('1081824')
  expect(halawa.unit).toBe('kg')
  await openSite(page, 'ar', `./${productHash(halawa)}`)
  await expect(
    page
      .locator('main')
      .getByText(
        `${formatPrice(halawa.prices['al-mahamid'], t.currency)} للكيلو`,
      ),
  ).toBeVisible()
})

test.describe('the cart when the branch changes', () => {
  test.beforeEach(async ({ page }) => {
    await chooseBranch(page, 'pickup', 'kilo-14')
    await fillCart(page, [
      { product: { ...almarai, price: 16.5 }, quantity: 2 },
      { product: { ...nido, price: 69 }, quantity: 1 },
    ])
  })

  test('prices follow the branch, and products it does not sell are flagged, left out of the total and easy to remove', async ({
    page,
  }) => {
    await openSite(page, 'ar', './#/cart')
    const form = page.getByRole('form', { name: t.order.title })
    const subtotal = form
      .locator('dt', { hasText: t.cart.subtotal })
      .locator('..')
    await expect(subtotal).toContainText(formatPrice(16.5 * 2 + 69, t.currency))
    await expect(form.getByText(t.cart.vatIncluded)).toBeVisible()
    expect(t.cart.vatIncluded).toBe('الأسعار شاملة ضريبة القيمة المضافة 15%')

    await switchBranch(page, 'al-harazat')
    await expect(subtotal).toContainText(formatPrice(16.5 * 2 + 72, t.currency))

    await switchBranch(page, 'al-mahamid')
    const items = page.getByRole('region', { name: t.cart.items })
    const milkLine = items.locator('li').filter({ hasText: almarai.name })
    await expect(milkLine).toContainText(t.cart.unavailable.badge)
    await expect(subtotal).toContainText(formatPrice(69, t.currency))
    await expect(
      form.getByRole('button', { name: t.order.send }),
    ).toBeDisabled()
    await expect(form.getByText(t.order.unavailableHint)).toBeVisible()

    await page
      .getByRole('button', { name: t.cart.unavailable.removeAll })
      .click()
    await expect(milkLine).toHaveCount(0)
    await expect(
      items.locator('li').filter({ hasText: nido.name }),
    ).toHaveCount(1)
    await expect(form.getByText(t.order.unavailableHint)).toHaveCount(0)
  })
})
