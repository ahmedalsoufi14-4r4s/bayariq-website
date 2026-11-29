import { categoryHash, productHash } from '../src/lib/routes.js'
import { expect, test } from './test.js'
import {
  openSite,
  products,
  recordLayoutShifts,
  store,
  texts,
  totalLayoutShift,
  waitForFonts,
  waitForProducts,
} from './helpers.js'

const LANGUAGES = ['ar', 'en']
const WIDTHS = [360, 1280]

// Only these two are saved to screenshots/ for a visual check.
const SCREENSHOTS = ['ar-360', 'en-1280']

for (const language of LANGUAGES) {
  for (const width of WIDTHS) {
    test(`${language} at ${width}px: right direction, no console errors, no sideways scrolling, no placeholder text`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      const errors = await openSite(page, language)
      await page.waitForLoadState('networkidle')

      const html = page.locator('html')
      await expect(html).toHaveAttribute('lang', language)
      await expect(html).toHaveAttribute(
        'dir',
        language === 'ar' ? 'rtl' : 'ltr',
      )
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        store[`name_${language}`],
      )

      const hasSidewaysScroll = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      )
      expect(hasSidewaysScroll).toBe(false)
      expect(errors).toEqual([])

      // Missing details must show as "coming soon" or be hidden, never as a raw tag.
      await expect(page.locator('body')).not.toContainText('NEEDS-AHMED')
      await expect(page.locator('body')).not.toContainText('TODO')

      const name = `${language}-${width}`
      if (SCREENSHOTS.includes(name)) {
        await page.screenshot({
          path: `screenshots/${name}.png`,
          fullPage: true,
        })
      }
    })
  }
}

// Every other kind of page: no console errors, no sideways scrolling, no placeholder text.
for (const width of WIDTHS) {
  test(`at ${width}px the category, search, product, cart, branches and info pages fit, without errors`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    const errors = await openSite(page, 'ar')
    for (const address of [
      categoryHash('dairy'),
      '#/search?q=%D8%AD%D9%84%D9%8A%D8%A8',
      productHash(products[0]),
      '#/cart',
      '#/branches',
      '#/delivery',
      '#/returns',
      '#/privacy',
      '#/contact',
    ]) {
      await page.goto(`./${address}`)
      await page.locator('main h1').waitFor()
      const hasSidewaysScroll = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      )
      expect(hasSidewaysScroll, address).toBe(false)
      await expect(page.locator('body')).not.toContainText('NEEDS-AHMED')
      await expect(page.locator('body')).not.toContainText('TODO')
    }
    expect(errors).toEqual([])
  })
}

for (const width of WIDTHS) {
  test(`at ${width}px the sticky header stays on top of product cards scrolled under it`, async ({
    page,
  }) => {
    // A short window lets even the last row of cards scroll up under the header.
    await page.setViewportSize({ width, height: 400 })
    await page.goto(`./${categoryHash('dairy')}`)
    await waitForProducts(page)

    // The first card and one further down the list.
    const dairy = products.filter((product) => product.category === 'dairy')
    for (const product of [dairy[0], dairy.at(-1)]) {
      const addButton = page.locator('main').getByRole('button', {
        name: `${texts.ar.cart.add}: ${product.name}`,
      })

      // Scroll until the middle of the button sits behind the middle of the header,
      // then ask the browser which element is drawn on top at that point.
      const result = await addButton.evaluate((button) => {
        const header = document.querySelector('header')
        const headerBox = header.getBoundingClientRect()
        const headerMiddle = headerBox.top + headerBox.height / 2
        const buttonBox = button.getBoundingClientRect()
        window.scrollBy(0, buttonBox.top + buttonBox.height / 2 - headerMiddle)

        const box = button.getBoundingClientRect()
        const x = box.left + box.width / 2
        const y = box.top + box.height / 2
        return {
          isUnderHeader: y > headerBox.top && y < headerBox.bottom,
          isHeaderOnTop: header.contains(document.elementFromPoint(x, y)),
        }
      })

      expect(result.isUnderHeader).toBe(true)
      expect(result.isHeaderOnTop, product.name).toBe(true)
    }
  })
}

// True when the dialog (or its dark backdrop) is what the browser draws at the middle of the header.
function coversHeader(dialog) {
  return dialog.evaluate((dialogElement) => {
    const headerBox = document.querySelector('header').getBoundingClientRect()
    const dialogBox = dialogElement.getBoundingClientRect()
    const x = dialogBox.left + dialogBox.width / 2
    const y = headerBox.top + headerBox.height / 2
    return dialogElement.contains(document.elementFromPoint(x, y))
  })
}

for (const width of WIDTHS) {
  test(`at ${width}px the branch chooser and the categories panel open above the sticky header`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    await page.goto('./')
    const t = texts.ar

    await page.locator('header + div').getByRole('button').first().click()
    const chooser = page.getByRole('dialog', { name: t.chooser.title })
    await expect(chooser).toBeVisible()
    expect(await coversHeader(chooser)).toBe(true)
    await page.keyboard.press('Escape')

    const opener =
      width < 768
        ? page
            .getByRole('navigation', { name: t.bottomNav.label })
            .getByRole('button', { name: t.bottomNav.categories })
        : page
            .locator('header')
            .getByRole('button', { name: t.categories.button })
    await opener.click()
    const menu = page.getByRole('dialog', { name: t.categories.title })
    await expect(menu).toBeVisible()
    expect(await coversHeader(menu)).toBe(true)
  })
}

// 768px too: there the logo, the categories button and the other buttons share one row, which a
// wider font could break onto two.
for (const language of LANGUAGES) {
  for (const width of [360, 768, 1280]) {
    test(`${language} at ${width}px: nothing jumps when the web font arrives late`, async ({
      page,
    }) => {
      // Holds the font files back for 1.5 s, like a slow phone connection, so the page
      // first shows in a system font and then swaps to IBM Plex Sans Arabic.
      await page.route('**/*.woff2', async (route) => {
        await new Promise((resolve) => setTimeout(resolve, 1500))
        await route.continue()
      })
      await page.setViewportSize({ width, height: 800 })
      await openSite(page, language)
      await recordLayoutShifts(page, { fromPageStart: true })
      await waitForFonts(page)
      await waitForProducts(page)

      expect(await totalLayoutShift(page)).toBeLessThan(0.01)
    })
  }
}
