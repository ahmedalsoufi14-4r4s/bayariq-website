import { categoryHash, productHash, searchHash } from '../src/lib/routes.js'
import { fillIn } from '../src/lib/text.js'
import {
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
const name = store.name_ar
const dairy = categories.find(({ id }) => id === 'dairy')
const milk = products[0]
const searchTitle = fillIn(t.searchPage.title, { query: 'حليب' })

// Every page of the site: its address, its browser tab title and its h1.
const PAGES = [
  { hash: '', title: t.meta.title, heading: name },
  { hash: categoryHash('dairy'), title: dairy.name_ar, heading: dairy.name_ar },
  { hash: searchHash('حليب'), title: searchTitle, heading: searchTitle },
  { hash: productHash(milk), title: milk.name, heading: milk.name },
  { hash: '#/cart', title: t.cart.title, heading: t.cart.title },
  { hash: '#/branches', title: t.contact.title, heading: t.contact.title },
  ...['delivery', 'returns', 'privacy', 'contact'].map((page) => ({
    hash: `#/${page}`,
    title: t.info[page].title,
    heading: t.info[page].title,
  })),
]

test('every page has its own address, browser tab title and heading', async ({
  page,
}) => {
  const errors = await openSite(page, 'ar')
  for (const { hash, title, heading } of PAGES) {
    await page.goto(`./${hash}`)
    await expect(page.locator('main h1')).toHaveText(heading)
    await expect(page).toHaveTitle(
      title === t.meta.title ? title : `${title} | ${name}`,
    )
  }
  expect(errors).toEqual([])
})

test('the tab title follows the language on every page', async ({ page }) => {
  await openSite(page, 'en', `./${categoryHash('dairy')}`)
  await expect(page).toHaveTitle(`${dairy.name_en} | ${store.name_en}`)
  await page.getByRole('button', { name: texts.en.switchLanguage }).click()
  await expect(page).toHaveTitle(`${dairy.name_ar} | ${name}`)
})

test('an unknown address says the page was not found, with a way home', async ({
  page,
}) => {
  for (const hash of ['#/nothing-here', '#/category/nothing', '#/product/0']) {
    await openSite(page, 'ar', `./${hash}`)
    await expect(page.locator('main h1')).toHaveText(t.notFound.title)
  }
  await page.getByRole('link', { name: t.notFound.home }).click()
  await expect(page).toHaveURL(/bayariq-website\/#\/$/)
})

test('links change the address, focus moves to the new page, and Back returns to the same place in the list', async ({
  page,
}) => {
  await openSite(page, 'ar', `./${categoryHash('dairy')}`)
  await waitForProducts(page)
  // A card far down the list.
  const link = page.locator('main article h3 a').nth(17)
  const product = { name: (await link.textContent()).trim() }
  product.id = categoryProducts('dairy').find(
    (item) => item.name === product.name,
  ).id
  await link.scrollIntoViewIfNeeded()
  const scrollY = await page.evaluate(() => window.scrollY)
  expect(scrollY).toBeGreaterThan(500)

  await link.click()
  await expect(page).toHaveURL(new RegExp(`#/product/${product.id}`))
  await expect(page.locator('main h1')).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)

  await page.goBack()
  await expect(page.locator('main h1')).toHaveText(dairy.name_ar)
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(scrollY - 5)
  await page.goForward()
  await expect(page.locator('main h1')).toHaveText(product.name)
})

test('a product address without its category still finds the product', async ({
  page,
}) => {
  // The last category, so every category before it is looked through.
  const [toy] = categoryProducts('toys')
  await openSite(page, 'ar', `./#/product/${toy.id}`)
  await expect(page.locator('main h1')).toHaveText(toy.name)
})
