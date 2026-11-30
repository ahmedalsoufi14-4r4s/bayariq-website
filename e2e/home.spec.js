import { rowProducts } from '../src/lib/catalog.js'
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
  await page.setViewportSize({ width: 1280, height: 800 })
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

test('at 360 × 740 the banner is short: the category tiles start on the first screen, and its pictures are not even loaded', async ({
  page,
}) => {
  const pictures = []
  page.on('request', (request) => {
    if (/storefront|images\/products\//.test(request.url())) {
      pictures.push(request.url())
    }
  })
  await page.setViewportSize({ width: 360, height: 740 })
  for (const language of ['ar', 'en']) {
    const languageTexts = texts[language]
    await openSite(page, language)
    await waitForProducts(page)
    await expect(banner(page).locator('img')).toHaveCount(0)
    // The first row of tiles starts above the bottom bar, on the first screen.
    const bar = page.getByRole('navigation', {
      name: languageTexts.bottomNav.label,
    })
    const firstTile = page
      .getByRole('region', { name: languageTexts.home.categories })
      .getByRole('link')
      .first()
    expect((await firstTile.boundingBox()).y).toBeLessThan(
      (await bar.boundingBox()).y,
    )
    // The banner still has its title, text, button and dots; the store's name is for screen
    // readers (the header shows it).
    await expect(activeSlide(page).getByRole('heading')).toBeVisible()
    await expect(
      activeSlide(page).getByRole('link', {
        name: languageTexts.banner.delivery.cta,
      }),
    ).toBeVisible()
    await expect(banner(page).locator('[aria-current="true"]')).toBeVisible()
    await expect(page.locator('main h1')).toHaveText(
      language === 'ar' ? store.name_ar : store.name_en,
    )
  }
  expect(pictures).toEqual([])

  // From 1280px nothing changed: the banner is as tall as before, with its storefront photo.
  await page.setViewportSize({ width: 1280, height: 800 })
  await expect(banner(page).locator('img').first()).toBeVisible()
  expect((await banner(page).boundingBox()).height).toBe(440)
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
  // The products with a photo first, without the featured ones (they have their own row).
  const featuredIds = new Set(products.map((item) => item.id))
  const expected = rowProducts(categoryProducts('dairy'), featuredIds, 12)
  await expect(row.locator('article h3')).toHaveText(
    expected.map((item) => item.name),
  )
  expect(expected.some((item) => item.featured)).toBe(false)

  const seeAll = row.getByRole('link', {
    name: `${t.home.seeAll}: ${dairy.name_ar}`,
  })
  await seeAll.click()
  await expect(page.locator('main h1')).toHaveText(dairy.name_ar)
})

test('no product shows in two rows of the home page', async ({ page }) => {
  await openSite(page, 'ar')
  await waitForProducts(page)
  // Each row loads when it comes near, so the page goes down one row at a time.
  const rows = page.locator(
    '#featured-row, main section[aria-labelledby^="row-"]',
  )
  for (const row of await rows.all()) {
    await row.scrollIntoViewIfNeeded()
    await expect(row.locator('article').first()).toBeVisible()
  }
  const ids = await page
    .locator('main section ul > li article')
    .evaluateAll((cards) =>
      cards.map((card) => card.querySelector('a[href*="product/"]').hash),
    )
  expect(ids.length).toBeGreaterThan(100)
  expect(ids.filter((id, index) => ids.indexOf(id) !== index)).toEqual([])
})

for (const language of ['ar', 'en']) {
  test(`the product rows swipe without a scrollbar and snap; from md up two arrows scroll them, the right way in ${language === 'ar' ? 'Arabic' : 'English'}`, async ({
    page,
  }) => {
    const languageTexts = texts[language]
    await page.setViewportSize({ width: 1280, height: 800 })
    await openSite(page, language)
    await waitForProducts(page)
    const row = page.getByRole('list', { name: languageTexts.home.featured })
    await row.evaluate((list) => list.scrollIntoView({ block: 'center' }))
    await expect(row).toHaveCSS('scrollbar-width', 'none')
    await expect(row).toHaveCSS('scroll-snap-type', 'x mandatory')
    await expect(row).toHaveCSS('overflow-x', 'auto')
    const previous = page.getByRole('button', {
      name: `${languageTexts.home.previous}: ${languageTexts.home.featured}`,
    })
    const next = page.getByRole('button', {
      name: `${languageTexts.home.next}: ${languageTexts.home.featured}`,
    })

    // At the start only "next" shows, 44px, on the end side: the left in Arabic.
    await expect(previous).toBeHidden()
    await expect(next).toBeVisible()
    const nextBox = await next.boundingBox()
    const rowBox = await row.boundingBox()
    expect(nextBox.width).toBeGreaterThanOrEqual(44)
    expect(nextBox.height).toBeGreaterThanOrEqual(44)
    const isOnTheLeft = nextBox.x < rowBox.x + rowBox.width / 2
    expect(isOnTheLeft).toBe(language === 'ar')

    // The keyboard: Enter on "next" scrolls toward the end (scrollLeft goes below 0 in Arabic).
    await next.focus()
    await page.keyboard.press('Enter')
    const scrolled = () => row.evaluate((list) => list.scrollLeft)
    if (language === 'ar') await expect.poll(scrolled).toBeLessThan(0)
    else await expect.poll(scrolled).toBeGreaterThan(0)
    await expect(previous).toBeVisible()

    // At the end (as after a swipe) "next" hides, and the keyboard focus moves to "previous".
    await row.evaluate((list) =>
      list.scrollTo({
        left: (getComputedStyle(list).direction === 'rtl' ? -1 : 1) * 99999,
      }),
    )
    await expect(next).toBeHidden()
    await expect(previous).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(next).toBeVisible()

    // Phones swipe: no arrows there.
    await page.setViewportSize({ width: 360, height: 800 })
    await expect(next).toBeHidden()
    await expect(previous).toBeHidden()
  })
}
