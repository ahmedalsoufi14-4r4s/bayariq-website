import {
  countPriceRanges,
  filterCatalog,
  getBrand,
  getSize,
  listBrands,
  sortProducts,
} from '../src/lib/catalog.js'
import { formatPrice } from '../src/lib/price.js'
import { categoryHash, productHash } from '../src/lib/routes.js'
import { fillIn } from '../src/lib/text.js'
import {
  categoryProducts,
  openSite,
  products,
  store,
  texts,
  waitForProducts,
} from './helpers.js'
import { expect, test } from './test.js'

const t = texts.ar
const PAGE_SIZE = 24
const dairy = categoryProducts('dairy')
const brands = listBrands(dairy)

function cardTitles(page) {
  return page.locator('main article h3')
}

// The price on each card on the page, as a number (products without a price are left out).
async function cardPrices(page) {
  const texts = await page.locator('main article h3 + p + p').allTextContents()
  return texts
    .map((text) => parseFloat(text))
    .filter((price) => !Number.isNaN(price))
}

function countLine(page, count) {
  return page.getByText(fillIn(t.listing.count, { count }), { exact: true })
}

function filters(page) {
  return page.getByRole('region', { name: t.filters.title })
}

test('by default featured products come first, then the ones with a photo', async ({
  page,
}) => {
  await openSite(page, 'ar', `./${categoryHash('dairy')}`)
  await waitForProducts(page)
  const expected = sortProducts(dairy, 'featured').slice(0, PAGE_SIZE)
  await expect(cardTitles(page)).toHaveText(expected.map((item) => item.name))
  // Featured (0), then with a photo (1), then the rest (2): never going back.
  const ranks = expected.map((item) => (item.featured ? 0 : item.image ? 1 : 2))
  expect(ranks).toEqual([...ranks].sort())
  await expect(
    page.getByRole('button', { name: t.filters.sorts.featured }),
  ).toHaveAttribute('aria-pressed', 'true')
})

test('sorting by price both ways and by name changes the list and the address, and survives a reload', async ({
  page,
}) => {
  await openSite(page, 'ar', `./${categoryHash('dairy')}`)
  await waitForProducts(page)

  await page.getByRole('button', { name: t.filters.sorts['price-low'] }).click()
  await expect(page).toHaveURL(/sort=price-low/)
  let prices = await cardPrices(page)
  expect(prices).toEqual([...prices].sort((a, b) => a - b))
  expect(prices[0]).toBe(sortProducts(dairy, 'price-low')[0].price)

  await page
    .getByRole('button', { name: t.filters.sorts['price-high'] })
    .click()
  prices = await cardPrices(page)
  expect(prices).toEqual([...prices].sort((a, b) => b - a))

  await page.getByRole('button', { name: t.filters.sorts.name }).click()
  await expect(cardTitles(page).first()).toHaveText(
    sortProducts(dairy, 'name')[0].name,
  )
  await page.reload()
  await expect(
    page.getByRole('button', { name: t.filters.sorts.name }),
  ).toHaveAttribute('aria-pressed', 'true')
  await expect(cardTitles(page).first()).toHaveText(
    sortProducts(dairy, 'name')[0].name,
  )
})

test('the brand filter lists brands with at least 3 products, and shows only the chosen ones', async ({
  page,
}) => {
  expect(brands.every((brand) => brand.count >= 3)).toBe(true)
  await openSite(page, 'ar', `./${categoryHash('dairy')}`)
  await waitForProducts(page)
  const panel = filters(page)
  // The biggest brands first, with their counts; the rest behind "show all brands".
  const boxes = panel.getByRole('checkbox')
  await expect(boxes).toHaveCount(Math.min(8, brands.length))
  await panel
    .getByRole('button', {
      name: fillIn(t.filters.allBrands, { count: brands.length }),
    })
    .click()
  await expect(boxes).toHaveCount(brands.length)

  const [first, second] = brands
  await panel.getByRole('checkbox', { name: new RegExp(first.label) }).check()
  await expect(countLine(page, first.count)).toBeVisible()
  for (const name of await cardTitles(page).allTextContents()) {
    expect(getBrand(name)?.key).toBe(first.key)
  }
  await panel.getByRole('checkbox', { name: new RegExp(second.label) }).check()
  await expect(countLine(page, first.count + second.count)).toBeVisible()
  await expect(page).toHaveURL(/brand=/)

  // The chosen brands show as chips above the list; one click takes a brand off.
  await page
    .getByRole('button', { name: `${t.filters.remove} ${second.label}` })
    .click()
  await expect(countLine(page, first.count)).toBeVisible()
  await page.getByRole('button', { name: t.filters.clear }).first().click()
  await expect(countLine(page, dairy.length)).toBeVisible()
})

test('the price filter keeps one price range, with how many products each range has', async ({
  page,
}) => {
  await openSite(page, 'ar', `./${categoryHash('dairy')}`)
  await waitForProducts(page)
  const ranges = countPriceRanges(dairy)
  const range = ranges[1]
  const label = fillIn(t.filters.between, {
    from: range.from,
    to: range.to,
    currency: t.currency,
  })
  await filters(page).getByRole('radio', { name: label }).check()
  await expect(countLine(page, range.count)).toBeVisible()
  for (const price of await cardPrices(page)) {
    expect(price).toBeGreaterThanOrEqual(range.from)
    expect(price).toBeLessThan(range.to)
  }
  await expect(page).toHaveURL(new RegExp(`price=${range.id}`))
  expect(filterCatalog(dairy, { priceRange: range.id })).toHaveLength(
    range.count,
  )
  await filters(page).getByRole('radio', { name: t.filters.anyPrice }).check()
  await expect(countLine(page, dairy.length)).toBeVisible()
})

test('"show more" adds the next cards, keeps the count, and Back still leaves the page', async ({
  page,
}) => {
  await openSite(page, 'ar')
  await page.goto(`./${categoryHash('dairy')}`)
  await waitForProducts(page)
  await page.getByRole('button', { name: t.listing.showMore }).click()
  await expect(page.locator('main article')).toHaveCount(PAGE_SIZE * 2)
  await expect(
    page.getByText(
      fillIn(t.listing.shown, { shown: PAGE_SIZE * 2, total: dairy.length }),
    ),
  ).toBeVisible()
  // The filters change the address without a new step in the history.
  await page.goBack()
  await expect(page.locator('main h1')).toHaveText(store.name_ar)
  await expect(page).not.toHaveURL(/category/)
})

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 800 } })

  test('the filters open under a button, which says how many are on', async ({
    page,
  }) => {
    await openSite(page, 'ar', `./${categoryHash('dairy')}?price=0-10`)
    await waitForProducts(page)
    const toggle = page.getByRole('button', { name: `${t.filters.button} (1)` })
    await expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await expect(filters(page)).toBeHidden()
    await toggle.click()
    await expect(filters(page)).toBeVisible()
    await expect(
      filters(page).getByRole('radio', { name: /أقل من 10/ }),
    ).toBeChecked()
  })
})

test('cards show the size printed in the name, or the unit', async ({
  page,
}) => {
  await openSite(page, 'ar')
  await waitForProducts(page)
  for (const product of products.slice(0, 4)) {
    const card = page
      .locator('main article')
      .filter({ hasText: product.name })
      .first()
    await expect(card).toContainText(
      getSize(product.name) ?? t.products.units[product.unit],
    )
  }
})

test('the product page shows the size and the brand, and similar products of the same brand come first', async ({
  page,
}) => {
  const product = dairy.find(
    (item) => getSize(item.name) && getBrand(item.name)?.key === brands[0].key,
  )
  await openSite(page, 'ar', `./${productHash(product)}`)
  await expect(page.locator('main dl')).toContainText(getSize(product.name))
  await expect(page.locator('main dl')).toContainText(
    getBrand(product.name).label,
  )
  await expect(
    page.getByText(formatPrice(product.price, t.currency)).first(),
  ).toBeVisible()
  const similar = page.getByRole('list', { name: t.productPage.similar })
  const names = await similar.locator('h3').allTextContents()
  expect(names.length).toBeGreaterThan(0)
  for (const name of names.slice(
    0,
    Math.min(names.length, brands[0].count - 1),
  )) {
    expect(getBrand(name)?.key).toBe(brands[0].key)
  }
})
