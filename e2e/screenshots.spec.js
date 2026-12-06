import { categoryHash, productHash } from '../src/lib/routes.js'
import { expect, test } from './test.js'
import {
  fillCart,
  openSite,
  products,
  texts,
  waitForFonts,
  waitForProducts,
} from './helpers.js'

// The design check from CLAUDE.md ("Checks before finishing"): the home page, a category, a
// product, the cart, the open chat and one tour step, on a phone in Arabic and on a desktop in
// English, in light and dark mode. screenshots/ is git-ignored; look at them after every design
// change. Is the 60-30-10 split visible, and is red rare and on the right things?
const SCREENS = [
  { width: 360, language: 'ar' },
  { width: 1280, language: 'en' },
]

// Photos are lazy-loaded, and the home page's rows only load when they come near: scrolling
// down the whole page first brings them all into the screenshot.
async function loadPhotos(page) {
  const height = await page.evaluate(() => document.body.scrollHeight)
  for (let y = 0; y < height; y += 500) {
    await page.evaluate((top) => window.scrollTo(0, top), y)
    await page.waitForTimeout(50)
  }
  for (const photo of await page.locator('img').all()) {
    if (await photo.isVisible()) await photo.scrollIntoViewIfNeeded()
  }
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect
    .poll(
      () =>
        page
          .locator('img')
          .evaluateAll((photos) =>
            photos.every(
              (photo) =>
                photo.complete ||
                !photo.checkVisibility({ visibilityProperty: true }),
            ),
          ),
      { timeout: 20_000 },
    )
    .toBe(true)
}

for (const theme of ['light', 'dark']) {
  test.describe(`${theme} mode`, () => {
    test.use({ colorScheme: theme })

    for (const { width, language } of SCREENS) {
      const name = `${language}-${width}-${theme}`
      const t = texts[language]

      test(`screenshots: pages, chat and tour step, ${name}`, async ({
        page,
      }) => {
        await page.setViewportSize({ width, height: 800 })
        await fillCart(page, [
          { product: products[0], quantity: 2 },
          { product: products[1], quantity: 1 },
        ])
        await openSite(page, language)
        await waitForFonts(page)
        await waitForProducts(page)
        await loadPhotos(page)
        await page.screenshot({
          path: `screenshots/page-${name}.png`,
          fullPage: true,
        })

        for (const [file, address] of [
          ['category', categoryHash('dairy')],
          ['product', productHash(products[0])],
          ['cart', '#/cart'],
        ]) {
          await page.goto(`./${address}`)
          await page.locator('main h1').waitFor()
          await loadPhotos(page)
          await page.screenshot({ path: `screenshots/${file}-${name}.png` })
        }

        // The chat with a product answer: bubbles, a found product and chips.
        await page.goto('./')
        await waitForProducts(page)
        await page.getByRole('button', { name: t.chat.open }).click()
        const chat = page.getByRole('dialog', { name: t.chat.title })
        await chat
          .getByRole('textbox', { name: t.chat.inputLabel })
          .fill(products[0].name)
        await chat.getByRole('button', { name: t.chat.send }).click()
        await expect(
          chat.getByText(t.chat.products, { exact: true }),
        ).toBeVisible()
        await page.screenshot({ path: `screenshots/chat-${name}.png` })
        await page.keyboard.press('Escape')

        // The third tour step (delivery or pickup), started from Help.
        await page
          .locator('header + div')
          .getByRole('button', { name: t.branchBar.help })
          .click()
        const tour = page.getByRole('dialog', { name: t.tour.label })
        for (let step = 0; step < 2; step++) {
          await tour.getByRole('button', { name: t.tour.next }).click()
        }
        await expect(tour.getByText(/^3 \//)).toBeVisible()
        await page.screenshot({ path: `screenshots/tour-${name}.png` })
      })
    }
  })
}
