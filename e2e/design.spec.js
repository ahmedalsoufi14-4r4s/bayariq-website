import { categoryHash, productHash } from '../src/lib/routes.js'
import { expect, test } from './test.js'
import {
  addButton,
  categories,
  fillCart,
  findLowContrastText,
  products,
  recordLayoutShifts,
  texts,
  tokenColor,
  totalLayoutShift,
  waitForFonts,
  waitForProducts,
} from './helpers.js'

const t = texts.ar
const THEMES = ['light', 'dark']
const [firstProduct] = products

function productCard(page, product) {
  return page.locator('main article').filter({
    has: page.getByRole('heading', { name: product.name, exact: true }),
  })
}

// The color in the middle of each moving circle that locator finds (--circle-color, see
// src/components/Circle.jsx), written the way the browser writes colors, so the checker can paint it.
function circleColors(locator) {
  return locator.evaluateAll((circles) =>
    circles.map((circle) => {
      const probe = document.createElement('div')
      probe.style.backgroundColor = 'var(--circle-color)'
      circle.append(probe)
      const color = getComputedStyle(probe).backgroundColor
      probe.remove()
      return color
    }),
  )
}

// Waits until nothing on the page is still fading or sliding in.
function waitUntilStill(page) {
  return expect
    .poll(() =>
      page.evaluate(
        () =>
          document
            .getAnimations()
            .filter(
              (animation) =>
                animation.effect?.getTiming().iterations !== Infinity,
            ).length,
      ),
    )
    .toBe(0)
}

for (const theme of THEMES) {
  test.describe(`${theme} mode`, () => {
    test.use({ colorScheme: theme })

    test('60-30-10: white (or dark) page, green bands, red only on the key actions', async ({
      page,
    }) => {
      await page.goto('./')
      await waitForProducts(page)
      const canvas = await tokenColor(page, 'canvas')
      const main = await tokenColor(page, 'main')
      const accent = await tokenColor(page, 'accent')

      await expect(page.locator('body')).toHaveCSS('background-color', canvas)
      for (const greenArea of ['header', '#home', 'footer']) {
        await expect(page.locator(greenArea)).toHaveCSS(
          'background-color',
          main,
        )
      }

      // The cards' "+" is green, not red: red stays rare.
      await expect(addButton(page, firstProduct)).toHaveCSS(
        'background-color',
        main,
      )
      const redCount = await page
        .locator('main button, main a')
        .evaluateAll(
          (elements, color) =>
            elements.filter(
              (element) =>
                element.checkVisibility({ visibilityProperty: true }) &&
                getComputedStyle(element).backgroundColor === color,
            ).length,
          accent,
        )
      // The banner's main button only: never one red button per card.
      expect(redCount).toBeLessThanOrEqual(1)

      // Red: the cart count, the chat button, Add to cart on the product page, Send order.
      await addButton(page, firstProduct).click()
      await expect(
        page.locator('header').getByText('1', { exact: true }),
      ).toHaveCSS('background-color', accent)
      await expect(page.getByRole('button', { name: t.chat.open })).toHaveCSS(
        'background-color',
        accent,
      )
      await page.goto(`./${productHash(firstProduct)}`)
      await expect(
        page.getByRole('button', { name: t.cart.add, exact: true }),
      ).toHaveCSS('background-color', accent)
    })

    test('all visible text passes AA contrast, on every kind of page and in the dialogs', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 800 })
      await fillCart(page, [{ product: firstProduct, quantity: 3 }])
      for (const address of [
        './',
        `./${categoryHash('dairy')}`,
        `./${productHash(firstProduct)}`,
        './#/cart',
        './#/branches',
        './#/delivery',
      ]) {
        await page.goto(address)
        await page.locator('main h1').waitFor()
        await waitUntilStill(page)
        expect(await findLowContrastText(page), address).toEqual([])
      }

      // The search suggestions.
      await page.goto('./')
      await page.getByRole('combobox', { name: t.search.label }).fill('حليب')
      await expect(
        page.getByRole('listbox', { name: t.search.suggestions }),
      ).toBeVisible()
      await waitUntilStill(page)
      expect(await findLowContrastText(page)).toEqual([])
      await page.keyboard.press('Escape')

      // The categories menu and the branch chooser.
      await page
        .getByRole('navigation', { name: t.bottomNav.label })
        .getByRole('button', { name: t.bottomNav.categories })
        .click()
      await waitUntilStill(page)
      expect(await findLowContrastText(page)).toEqual([])
      await page.keyboard.press('Escape')
      await page.locator('header + div').getByRole('button').first().click()
      await waitUntilStill(page)
      expect(await findLowContrastText(page)).toEqual([])
      await page.keyboard.press('Escape')

      // The chat panel with a product answer: bubbles, chips, a product row and its buttons.
      await page.getByRole('button', { name: t.chat.open }).click()
      const chat = page.getByRole('dialog', { name: t.chat.title })
      await chat
        .getByRole('textbox', { name: t.chat.inputLabel })
        .fill(firstProduct.name)
      await chat.getByRole('button', { name: t.chat.send }).click()
      await expect(
        chat.getByText(t.chat.products, { exact: true }),
      ).toBeVisible()
      await waitUntilStill(page)
      expect(await findLowContrastText(page)).toEqual([])
    })

    test('the moving circles of the hero never bring its text below AA, even with all of them behind it at once', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 800 })
      await page.goto('./')
      const heroCircles = page.locator('#home .circle')
      await expect(heroCircles).not.toHaveCount(0)
      // The worst moment that could ever happen: the strongest middle part of every circle
      // right behind the same text.
      expect(
        await findLowContrastText(page, {
          '#home': await circleColors(heroCircles),
        }),
      ).toEqual([])
    })
  })
}

test('the catalog pages stay clean: no moving circles behind them', async ({
  page,
}) => {
  await page.goto(`./${categoryHash('dairy')}`)
  await waitForProducts(page)
  await expect(page.locator('.circle')).toHaveCount(0)
})

test('categories use one set of SVG icons, never emoji', async ({ page }) => {
  await page.goto('./')
  const tiles = page.getByRole('region', { name: t.home.categories })
  for (const category of categories) {
    await expect(
      tiles.getByRole('link', { name: category.name_ar }).locator('svg'),
    ).toHaveCount(1)
  }
  expect(await page.locator('body').innerText()).not.toMatch(
    /\p{Emoji_Presentation}/u,
  )
})

test('icons and decorations are hidden from screen readers', async ({
  page,
}) => {
  await page.goto('./')
  await waitForProducts(page)
  const visibleToScreenReaders = await page.evaluate(
    () =>
      [...document.querySelectorAll('svg')].filter(
        (svg) => !svg.closest('[aria-hidden="true"]'),
      ).length,
  )
  expect(visibleToScreenReaders).toBe(0)
})

test.describe('with motion allowed', () => {
  test.use({ reducedMotion: 'no-preference' })

  test('cards fade and rise in when they scroll into view, one after another', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(`./${categoryHash('dairy')}`)
    await waitForProducts(page)
    const cards = page.locator('main li.reveal')
    const lastCard = cards.last()
    await expect(lastCard).toHaveCSS('opacity', '0')
    await lastCard.scrollIntoViewIfNeeded()
    await expect(lastCard).toHaveAttribute('data-revealed', 'true')
    await expect(lastCard).toHaveCSS('animation-name', 'reveal')
    await expect(lastCard).toHaveCSS('opacity', '1')

    await page.evaluate(() => window.scrollTo(0, 0))
    await expect(cards.nth(3)).toHaveAttribute('data-revealed', 'true')
    const delays = await cards.evaluateAll((items) =>
      items
        .slice(0, 4)
        .map((item) =>
          parseFloat(item.style.getPropertyValue('--reveal-delay')),
        ),
    )
    for (let index = 1; index < delays.length; index++) {
      expect(delays[index]).toBeGreaterThan(delays[index - 1])
    }
    expect(Math.max(...delays)).toBeLessThanOrEqual(240)
  })

  test('the card lifts, its + rises and presses, and the cart count pops', async ({
    page,
  }) => {
    await page.goto('./')
    await waitForProducts(page)
    const button = addButton(page, firstProduct)
    await button.scrollIntoViewIfNeeded()
    await waitUntilStill(page)

    await button.hover()
    await expect(productCard(page, firstProduct).first()).toHaveCSS(
      'translate',
      '0px -6px',
    )
    await expect(button).toHaveCSS('translate', '0px -2px')
    await page.mouse.down()
    await expect(button).toHaveCSS('scale', '0.9')
    await page.mouse.up()
    await expect(
      page.locator('header').getByText('1', { exact: true }),
    ).toHaveCSS('animation-name', 'pop')
  })

  test('on the product page, "in your cart" slides in after each Add to cart', async ({
    page,
  }) => {
    await page.goto(`./${productHash(firstProduct)}`)
    const add = page.getByRole('button', { name: t.cart.add, exact: true })
    await add.click()
    await expect(
      page.getByText(t.productPage.inCart.replace('{count}', 1)).locator('..'),
    ).toHaveCSS('animation-name', 'appear')
  })

  test('dialogs fade in, and the categories panel slides in from the start side', async ({
    page,
  }) => {
    await page.goto('./')
    // Before it opens, the panel waits just off the start side: the right in Arabic.
    await expect(page.locator('dialog.drawer')).toHaveCSS('translate', '100%')
    await page
      .locator('header')
      .getByRole('button', { name: t.categories.button })
      .click()
    const menu = page.getByRole('dialog', { name: t.categories.title })
    await expect(menu).toHaveCSS('transition-property', /opacity, translate/)
    await expect(menu).toHaveCSS('opacity', '1')
    await expect(menu).toHaveCSS('translate', 'none')
  })

  test('the animations never shift the layout', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 })
    for (const address of ['./', `./${categoryHash('dairy')}`]) {
      await page.goto(address)
      // This test is about the animations, so it starts measuring once the web font is in.
      // A font that arrives late is checked on its own in e2e/layout.spec.js.
      await waitForFonts(page)
      await waitForProducts(page)
      await recordLayoutShifts(page)
      // Scroll down the whole page so every section and card animates in.
      const pageHeight = await page.evaluate(() => document.body.scrollHeight)
      for (let y = 0; y < pageHeight; y += 400) {
        await page.mouse.wheel(0, 400)
        await page.waitForTimeout(50)
      }
      await expect(page.locator('main li.reveal').last()).toHaveCSS(
        'opacity',
        '1',
      )
      expect(await totalLayoutShift(page), address).toBeLessThan(0.01)
    }
  })
})

test('visitors who ask for less motion see every card at once, and nothing moves', async ({
  page,
}) => {
  // playwright.config.js asks for reduced motion in every test.
  await page.goto('./')
  await waitForProducts(page)
  const button = addButton(page, firstProduct)
  await expect(page.locator('main li.reveal').last()).toHaveCSS('opacity', '1')
  await button.hover()
  await expect(button).toHaveCSS('translate', 'none')
  await page.mouse.down()
  await expect(button).toHaveCSS('scale', 'none')
  await page.mouse.up()
  await expect(
    page.locator('header').getByText('1', { exact: true }),
  ).toHaveCSS('animation-name', 'none')
})

// Two extra screenshots for a visual check, next to the ones from e2e/screenshots.spec.js.
test('screenshot: the hero in Arabic at 1280px', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('./')
  await page.locator('#home').screenshot({ path: 'screenshots/hero.png' })
})

test.describe('dark mode screenshot', () => {
  test.use({ colorScheme: 'dark' })

  test('screenshot: a category page in dark mode at 1280px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await page.goto(`./${categoryHash('dairy')}`)
    await waitForProducts(page)
    await page.locator('main').screenshot({
      path: 'screenshots/products-dark.png',
      style: 'header { visibility: hidden; }',
    })
  })
})
