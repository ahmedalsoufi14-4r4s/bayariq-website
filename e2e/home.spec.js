import { categoryHash } from '../src/lib/routes.js'
import {
  categories,
  openSite,
  products,
  store,
  texts,
  waitForProducts,
} from './helpers.js'
import { expect, test } from './test.js'

const t = texts.ar

// True once a photo has really loaded, not only its empty box.
function hasLoaded(photo) {
  return photo.evaluate((image) => image.complete && image.naturalWidth > 0)
}

test('the hero leads to the categories and to the branches page', async ({
  page,
}) => {
  await page.goto('./')
  const hero = page.locator('#home')
  await hero.getByRole('link', { name: t.hero.browse }).click()
  await expect(
    page.getByRole('heading', { name: t.home.categories }),
  ).toBeInViewport()
  await hero.getByRole('link', { name: t.hero.branches }).click()
  await expect(page.locator('main h1')).toHaveText(t.contact.title)
})

for (const language of ['ar', 'en']) {
  test(`the hero shows the storefront and two photos from inside the branch, never an empty frame (${language})`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    await openSite(page, language)
    const hero = page.locator('#home')
    await expect(hero.getByRole('img')).toHaveCount(3)
    for (const alt of Object.values(texts[language].photos)) {
      const photo = hero.getByRole('img', { name: alt, exact: true })
      await photo.scrollIntoViewIfNeeded()
      await expect.poll(() => hasLoaded(photo)).toBe(true)
    }
  })
}

test('the home page shows every category as a tile that opens its page', async ({
  page,
}) => {
  await openSite(page, 'ar')
  const section = page.getByRole('region', { name: t.home.categories })
  const tiles = section.getByRole('link')
  await expect(tiles).toHaveCount(categories.length)
  for (const [index, category] of categories.entries()) {
    await expect(tiles.nth(index)).toHaveText(category.name_ar)
    await expect(tiles.nth(index)).toHaveAttribute(
      'href',
      categoryHash(category.id),
    )
    await expect(tiles.nth(index).locator('svg')).toBeVisible()
  }
  await tiles.first().click()
  await expect(page.locator('main h1')).toHaveText(categories[0].name_ar)
})

test('the home page shows the featured products, in order', async ({
  page,
}) => {
  await openSite(page, 'ar')
  await waitForProducts(page)
  const section = page.getByRole('region', { name: t.home.featured })
  await expect(section.locator('article h3')).toHaveText(
    products.map((product) => product.name),
  )
  // The first page of the site greets with the store's name.
  await expect(page.locator('main h1')).toHaveText(store.name_ar)
})
