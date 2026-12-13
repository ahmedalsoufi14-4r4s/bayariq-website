import { filterProducts, prepareProducts } from '../src/lib/productSearch.js'
import { formatPrice } from '../src/lib/price.js'
import { fillIn } from '../src/lib/text.js'
import {
  addButton,
  categories,
  categoryProducts,
  openSite,
  products,
  store,
  texts,
  waitForProducts,
} from './helpers.js'
import { expect, test } from './test.js'

const t = texts.ar
const allProducts = prepareProducts(
  categories.flatMap(({ id }) => categoryProducts(id)),
)

function searchBox(page) {
  return page.getByRole('combobox', { name: t.search.label })
}

function suggestions(page) {
  return page.getByRole('listbox', { name: t.search.suggestions })
}

test('the top strip shows the delivery rules from store.json and leads to the delivery page', async ({
  page,
}) => {
  await openSite(page, 'ar')
  const strip = page.getByRole('link', {
    name: fillIn(t.topStrip, {
      fee: store.delivery.zones[0].fee,
      free: store.delivery.freeFrom,
    }),
  })
  await expect(strip).toBeVisible()
  await strip.click()
  await expect(page.locator('main h1')).toHaveText(t.info.delivery.title)
})

test('search suggestions show each product with its picture, name and price, and the arrow keys and Enter open it', async ({
  page,
}) => {
  await openSite(page, 'ar')
  await waitForProducts(page)
  await searchBox(page).fill('حليب المراعي')
  const list = suggestions(page)
  await expect(list).toBeVisible()
  await expect(searchBox(page)).toHaveAttribute('aria-expanded', 'true')

  const options = list.getByRole('option')
  // Up to 6 products and "every result" at the end.
  await expect(options).toHaveCount(7)
  const first = options.first()
  await expect(first.locator('img, svg').first()).toBeVisible()
  await expect(first).toContainText(t.currency)

  await page.keyboard.press('ArrowDown')
  await expect(first).toHaveAttribute('aria-selected', 'true')
  await expect(searchBox(page)).toHaveAttribute(
    'aria-activedescendant',
    await first.getAttribute('id'),
  )
  const chosen = (await first.locator('bdi').textContent()).trim()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#\/product\//)
  await expect(page.locator('main h1')).toHaveText(chosen)
  // The box empties for the product page.
  await expect(searchBox(page)).toHaveValue('')
})

test('Enter without a suggestion opens the search page with every result, in every category', async ({
  page,
}) => {
  await openSite(page, 'ar')
  await searchBox(page).fill('زيت زيتون')
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#\/search\?q=/)
  await expect(page.locator('main h1')).toHaveText(
    fillIn(t.searchPage.title, { query: 'زيت زيتون' }),
  )
  await expect(searchBox(page)).toHaveValue('زيت زيتون')
  const count = filterProducts(allProducts, 'زيت زيتون').length
  await expect(
    page.getByText(fillIn(t.listing.count, { count }), { exact: true }),
  ).toBeVisible()
})

test('a category in the suggestions leads to its page, and Escape closes the list', async ({
  page,
}) => {
  await openSite(page, 'ar')
  const spices = categories.find(({ id }) => id === 'spices')
  await searchBox(page).fill('عطارة')
  await page.keyboard.press('Escape')
  await expect(suggestions(page)).toBeHidden()
  await expect(searchBox(page)).toHaveValue('عطارة')

  await page.keyboard.press('ArrowDown')
  const option = suggestions(page).getByRole('option', {
    name: new RegExp(spices.name_ar),
  })
  await option.click()
  await expect(page.locator('main h1')).toHaveText(spices.name_ar)
})

test('the clear button empties the search box and gives it focus back', async ({
  page,
}) => {
  await openSite(page, 'ar')
  const clear = page.getByRole('button', { name: t.search.clear })
  await expect(clear).toHaveCount(0)
  await searchBox(page).fill('حليب')
  await clear.click()
  await expect(searchBox(page)).toHaveValue('')
  await expect(searchBox(page)).toBeFocused()
  await expect(clear).toHaveCount(0)
})

test('the categories button opens every category with its icon and count, and a category opens its page', async ({
  page,
}) => {
  await openSite(page, 'ar')
  await waitForProducts(page)
  await page
    .locator('header')
    .getByRole('button', { name: t.categories.button })
    .click()
  const menu = page.getByRole('dialog', { name: t.categories.title })
  await expect(menu).toBeVisible()
  // The categories' list ("طلباتي" sits above it, as its own link).
  const links = menu.getByRole('list').getByRole('link')
  await expect(links).toHaveCount(categories.length)
  await expect(
    menu.getByRole('link', { name: new RegExp(t.myOrders.title) }),
  ).toBeVisible()
  for (const [index, category] of categories.entries()) {
    await expect(links.nth(index)).toContainText(category.name_ar)
    await expect(links.nth(index).locator('svg').first()).toBeVisible()
  }
  await expect(links.first()).toContainText(
    String(categoryProducts(categories[0].id).length),
  )

  await menu
    .getByRole('link', { name: new RegExp(categories[1].name_ar) })
    .click()
  await expect(menu).toBeHidden()
  await expect(page.locator('main h1')).toHaveText(categories[1].name_ar)
})

test('the cart button shows how many products are in the cart and their total', async ({
  page,
}) => {
  await openSite(page, 'ar')
  const [first, second] = products
  await addButton(page, first).click()
  await addButton(page, second).click()
  const cart = page.locator('header').getByRole('link', {
    name: fillIn(t.header.cartLabel, {
      count: 2,
      total: formatPrice(first.price + second.price, t.currency),
    }),
  })
  await expect(cart).toBeVisible()
  await expect(cart).toContainText(
    formatPrice(first.price + second.price, t.currency),
  )
  await cart.click()
  await expect(page.locator('main h1')).toHaveText(t.cart.title)
})
