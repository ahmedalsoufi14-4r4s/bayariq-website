import { expect, test } from './test.js'
import {
  findLowContrastText,
  openSite,
  texts,
  tourSteps,
  waitForFonts,
  waitForProducts,
} from './helpers.js'

const t = texts.ar

// On the home page every step has its element: the featured products give "Add to cart".
const steps = tourSteps
const SPOTLIGHT_PADDING = 8

function tour(page, language = 'ar') {
  return page.getByRole('dialog', { name: texts[language].tour.label })
}

function tooltip(page) {
  return page.locator('.tour-tooltip')
}

function spotlight(page) {
  return page.locator('.tour-spotlight')
}

function counter(page, current, total = steps.length, language = 'ar') {
  return tour(page, language).getByText(`${current} / ${total}`, {
    exact: true,
  })
}

// "Next", or "Start shopping" on the last step.
function nextButton(page, index, language = 'ar') {
  const { tour: tourTexts } = texts[language]
  const name = index === steps.length - 1 ? tourTexts.done : tourTexts.next
  return tour(page, language).getByRole('button', { name, exact: true })
}

// The Help button in the white bar under the header.
function helpButton(page, language = 'ar') {
  return page
    .locator('header + div')
    .getByRole('button', { name: texts[language].branchBar.help })
}

// Opens the home page with its products and starts the tour from the Help button.
async function startTour(page, language = 'ar') {
  await openSite(page, language)
  await waitForProducts(page)
  await waitForFonts(page)
  await helpButton(page, language).click()
  await expect(tour(page, language)).toBeVisible()
}

// The element a step points at: the first one that is on screen (the cart is in the bottom
// bar on phones and in the header on wider screens).
function stepTarget(page, step) {
  return page.locator(`${step.target} >> visible=true`).first()
}

// True when the spotlight sits exactly around the element, with its padding.
async function spotlightIsOn(page, target) {
  const [spot, box] = await Promise.all([
    spotlight(page).boundingBox(),
    target.boundingBox(),
  ])
  const expected = {
    x: box.x - SPOTLIGHT_PADDING,
    y: box.y - SPOTLIGHT_PADDING,
    width: box.width + SPOTLIGHT_PADDING * 2,
    height: box.height + SPOTLIGHT_PADDING * 2,
  }
  return ['x', 'y', 'width', 'height'].every(
    (side) => Math.abs(spot[side] - expected[side]) < 1,
  )
}

// Waits until nothing in the element is still sliding or fading in.
function waitUntilStill(locator) {
  return expect
    .poll(() =>
      locator.evaluate(
        (element) => element.getAnimations({ subtree: true }).length,
      ),
    )
    .toBe(0)
}

test.describe('on a first visit', () => {
  // Every other test starts with a branch chosen (playwright.config.js). This one starts with
  // empty storage, like a brand-new visitor.
  test.use({ storageState: { cookies: [], origins: [] } })

  test('the tour never starts by itself: only the branch chooser greets a new visitor', async ({
    page,
  }) => {
    await page.goto('./')
    await waitForProducts(page)
    await expect(
      page.getByRole('dialog', { name: t.chooser.title }),
    ).toBeVisible()
    await page.keyboard.press('Escape')
    await waitForFonts(page)
    // Nothing to wait for when checking that something does not happen, so this waits a moment.
    await page.waitForTimeout(1000)
    await expect(tour(page)).toHaveCount(0)
  })
})

test('a returning visitor never sees the tour unless they ask for help', async ({
  page,
}) => {
  await page.goto('./')
  await waitForProducts(page)
  await page.waitForTimeout(1000)
  await expect(tour(page)).toHaveCount(0)
  await expect(page.getByRole('dialog', { name: t.chooser.title })).toHaveCount(
    0,
  )
})

for (const width of [360, 1280]) {
  test(`at ${width}px Help starts the tour, and each step puts the spotlight on its element, on screen, with its text`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 })
    await startTour(page)

    for (const [index, step] of steps.entries()) {
      const target = stepTarget(page, step)
      await expect(counter(page, index + 1)).toBeVisible()
      await expect(
        tour(page).getByRole('heading', { name: t.tour.steps[step.id].title }),
      ).toBeVisible()
      await expect(
        tour(page).getByText(t.tour.steps[step.id].text),
      ).toBeVisible()
      await expect(target).toBeInViewport()
      await expect.poll(() => spotlightIsOn(page, target)).toBe(true)
      await expect(tooltip(page)).toBeInViewport({ ratio: 1 })
      await nextButton(page, index).click()
    }
    await expect(tour(page)).toBeHidden()
  })
}

test('Next and Back move between steps, Skip ends the tour, and the page and focus are given back', async ({
  page,
}) => {
  await startTour(page)
  await nextButton(page, 0).click()
  await expect(counter(page, 2)).toBeVisible()
  await tour(page).getByRole('button', { name: t.tour.back }).click()
  await expect(counter(page, 1)).toBeVisible()
  await expect(
    tour(page).getByRole('button', { name: t.tour.back }),
  ).toHaveCount(0)

  await tour(page).getByRole('button', { name: t.tour.skip }).click()
  await expect(tour(page)).toBeHidden()
  await expect(helpButton(page)).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})

test('the keyboard alone goes through the tour, and Escape skips it', async ({
  page,
}) => {
  await startTour(page)
  // Focus starts on "Next", so Enter goes on.
  await expect(nextButton(page, 0)).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(counter(page, 2)).toBeVisible()
  await expect(nextButton(page, 1)).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(tour(page)).toBeHidden()
})

test('a step whose element is not on the page is left out: no products, no "Add to cart" step', async ({
  page,
}) => {
  await openSite(page, 'ar', './#/cart')
  await waitForFonts(page)
  await helpButton(page).click()
  await expect(counter(page, 1, steps.length - 1)).toBeVisible()
})

test('the footer Help restarts the tour, and afterwards the page is back at the footer', async ({
  page,
}) => {
  await openSite(page, 'ar')
  await waitForProducts(page)
  const footerHelp = page
    .locator('footer')
    .getByRole('button', { name: t.branchBar.help })
  await footerHelp.scrollIntoViewIfNeeded()
  const scrollY = await page.evaluate(() => window.scrollY)
  await footerHelp.click()
  await expect(tour(page)).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(footerHelp).toBeFocused()
  expect(await page.evaluate(() => window.scrollY)).toBe(scrollY)
})

for (const language of ['ar', 'en']) {
  test(`at 360px in ${language === 'ar' ? 'Arabic' : 'English'} every tooltip fits on screen, with 44px buttons`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 640 })
    await startTour(page, language)
    for (const index of steps.keys()) {
      await expect(
        counter(page, index + 1, steps.length, language),
      ).toBeVisible()
      await expect(tooltip(page)).toBeInViewport({ ratio: 1 })
      for (const button of await tooltip(page).getByRole('button').all()) {
        const box = await button.boundingBox()
        expect(box.height).toBeGreaterThanOrEqual(44)
      }
      await nextButton(page, index, language).click()
    }
  })
}

test('visitors who ask for less motion get a spotlight and tooltip that jump, with no animation', async ({
  page,
}) => {
  // playwright.config.js asks for reduced motion in every test.
  await startTour(page)
  await nextButton(page, 0).click()
  await expect(counter(page, 2)).toBeVisible()
  for (const element of [tour(page), spotlight(page), tooltip(page)]) {
    await expect(element).toHaveCSS('transition-duration', '0s')
  }
  await expect(tooltip(page).locator('.card > div > div')).toHaveCSS(
    'animation-name',
    'none',
  )
})

test.describe('with motion allowed', () => {
  test.use({ reducedMotion: 'no-preference' })

  test('the spotlight and the tooltip glide between steps, and react to the pointer', async ({
    page,
  }) => {
    await startTour(page)
    await expect(spotlight(page)).toHaveAttribute('data-ready', 'true')
    await expect(spotlight(page)).toHaveCSS(
      'transition-property',
      'translate, width, height, border-radius',
    )
    await expect(spotlight(page)).toHaveCSS('transition-duration', '0.3s')
    await expect(tooltip(page)).toHaveCSS('transition-property', 'translate')

    // The tooltip is a card: it lifts under the pointer.
    await waitUntilStill(tour(page))
    const card = tooltip(page).locator('.card')
    await card.hover()
    await expect(card).toHaveCSS('translate', '0px -6px')

    // The spotlight's second ring glows under the pointer.
    await spotlight(page).hover()
    await expect
      .poll(() =>
        spotlight(page).evaluate(
          (element) => getComputedStyle(element, '::after').opacity,
        ),
      )
      .toBe('1')

    // "Skip" shrinks a little while pressed. The mouse leaves before it is let go, so the
    // press is not a click.
    const skip = tour(page).getByRole('button', { name: t.tour.skip })
    await skip.hover()
    await page.mouse.down()
    await expect(skip).toHaveCSS('scale', '0.95')
    await page.mouse.move(0, 0)
    await page.mouse.up()
  })
})

for (const theme of ['light', 'dark']) {
  test.describe(`${theme} mode`, () => {
    test.use({ colorScheme: theme })

    test('every step of the tour passes AA contrast', async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 800 })
      await startTour(page)
      for (const index of steps.keys()) {
        await expect(counter(page, index + 1)).toBeVisible()
        expect(await findLowContrastText(page)).toEqual([])
        await nextButton(page, index).click()
      }
    })
  })
}

// The screenshots of a tour step are taken in e2e/screenshots.spec.js.
