import { categoryHash } from '../src/lib/routes.js'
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
const SLIDES = ['delivery', 'attara', 'featured']

function banner(page) {
  return page.locator('#home')
}

// The slide on screen: the one that is not inert.
function activeSlide(page) {
  return banner(page).locator('[role="group"]:not([inert])')
}

function dot(page, number) {
  return banner(page).getByRole('button', {
    name: fillIn(t.banner.goTo, { current: number, total: SLIDES.length }),
  })
}

// True once a photo has really loaded, not only its empty box.
function hasLoaded(photo) {
  return photo.evaluate((image) => image.complete && image.naturalWidth > 0)
}

test('the banner shows the delivery, Attara and featured slides; the dots change them, and only the one on screen can be reached', async ({
  page,
}) => {
  await openSite(page, 'ar')
  await expect(page.locator('main h1')).toHaveText(store.name_ar)
  // The slides that are not on screen are inert, so they are not in the accessibility tree.
  await expect(banner(page).locator('[role="group"]')).toHaveCount(
    SLIDES.length,
  )
  await expect(activeSlide(page)).toHaveCount(1)
  await expect(activeSlide(page).getByRole('heading')).toHaveText(
    t.banner.delivery.title,
  )
  await expect(dot(page, 1)).toHaveAttribute('aria-current', 'true')
  // The delivery slide's text comes from store.json.
  await expect(activeSlide(page)).toContainText(
    fillIn(t.banner.delivery.text, {
      fee: store.delivery.zones[0].fee,
      free: store.delivery.freeFrom,
    }),
  )

  await dot(page, 2).click()
  await expect(activeSlide(page).getByRole('heading')).toHaveText(
    t.banner.attara.title,
  )
  await expect(
    activeSlide(page).getByRole('link', { name: t.banner.attara.cta }),
  ).toHaveAttribute('href', categoryHash('spices'))
  // The slides that are not on screen are hidden from Tab and screen readers.
  await expect(banner(page).locator('[inert]')).toHaveCount(SLIDES.length - 1)

  await dot(page, 3).click()
  await activeSlide(page)
    .getByRole('button', { name: t.banner.featured.cta })
    .click()
  await expect(page.locator('#featured-row')).toBeInViewport()
})

test('the banner pictures are never an empty frame: the photos load, and Attara is drawn', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await openSite(page, 'ar')
  await waitForProducts(page)
  const photos = banner(page).locator('img')
  // The storefront, and the featured products of the branch with a photo (Al Mahamid's have
  // none yet).
  const featuredWithPhoto = products.filter((product) => product.image).length
  await expect(photos).toHaveCount(1 + Math.min(featuredWithPhoto, 3))
  // The featured slide always shows three products: photos first, then drawings.
  await dot(page, 3).click()
  await expect(
    activeSlide(page).locator('img, svg[viewBox="0 0 64 64"]'),
  ).toHaveCount(3)
  await dot(page, 1).click()
  // The storefront loads first; the featured photos sit in the same place on the screen (in the
  // hidden slide), so they load too before their slide shows.
  await expect(photos.first()).toHaveAttribute('fetchpriority', 'high')
  for (const photo of await photos.all()) {
    await expect.poll(() => hasLoaded(photo)).toBe(true)
  }
  await dot(page, 2).click()
  await expect(
    activeSlide(page).locator('svg[viewBox="0 0 64 64"]'),
  ).toBeVisible()
})

test('visitors who ask for less motion get a banner that waits for them, with a button to play it', async ({
  page,
}) => {
  await page.clock.install()
  await openSite(page, 'ar')
  await expect(
    banner(page).getByRole('button', { name: t.banner.play }),
  ).toBeVisible()
  await page.clock.runFor(20000)
  await expect(dot(page, 1)).toHaveAttribute('aria-current', 'true')
})

test.describe('with motion allowed', () => {
  test.use({ reducedMotion: 'no-preference' })

  test('the banner moves on by itself every 6 seconds, holds still under the pointer, and the pause button stops it', async ({
    page,
  }) => {
    await page.clock.install()
    await openSite(page, 'ar')
    await expect(dot(page, 1)).toHaveAttribute('aria-current', 'true')
    await page.clock.runFor(6100)
    await expect(dot(page, 2)).toHaveAttribute('aria-current', 'true')

    await banner(page).hover()
    await page.clock.runFor(13000)
    await expect(dot(page, 2)).toHaveAttribute('aria-current', 'true')
    await page.mouse.move(0, 0)
    await page.clock.runFor(6100)
    await expect(dot(page, 3)).toHaveAttribute('aria-current', 'true')

    await banner(page).getByRole('button', { name: t.banner.pause }).click()
    await page.mouse.move(0, 0)
    await page.clock.runFor(13000)
    await expect(dot(page, 3)).toHaveAttribute('aria-current', 'true')
  })
})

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

test('a row shows the featured products in order, and there is no "why shop with us" section', async ({
  page,
}) => {
  await openSite(page, 'ar')
  await waitForProducts(page)
  const row = page.getByRole('list', { name: t.home.featured })
  await expect(row.locator('article h3')).toHaveText(
    products.map((product) => product.name),
  )
  await expect(page.getByText('لماذا تتسوق معنا؟')).toHaveCount(0)
})

test('rows of the main categories load when they come near, with a "see all" link to their page', async ({
  page,
}) => {
  const files = []
  page.on('request', (request) => {
    const match = request.url().match(/\/data\/(.+)\.json$/)
    if (match) files.push(match[1])
  })
  await openSite(page, 'ar')
  await waitForProducts(page)
  // At the top of the page, the rows further down have not loaded anything yet.
  expect(files).not.toContain('products/personal-care')

  const dairy = categories.find(({ id }) => id === 'dairy')
  const row = page.getByRole('region', { name: dairy.name_ar })
  await row.scrollIntoViewIfNeeded()
  await expect(row.locator('article').first()).toBeVisible()
  await expect(row.locator('article')).toHaveCount(12)
  expect(files).toContain('products/dairy')
  // The featured dairy products come first in their row.
  const featuredDairy = categoryProducts('dairy').filter(
    (item) => item.featured,
  )
  await expect(row.locator('article h3').first()).toHaveText(
    featuredDairy[0].name,
  )

  const seeAll = row.getByRole('link', {
    name: `${t.home.seeAll}: ${dairy.name_ar}`,
  })
  await seeAll.click()
  await expect(page.locator('main h1')).toHaveText(dairy.name_ar)
})
