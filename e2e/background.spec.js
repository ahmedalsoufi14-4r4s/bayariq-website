import { expect, test } from './test.js'

// Everything that moves in the background: the circles in the hero, the layered waves at the
// edges of the green bands, and the star pattern and tiles in the hero.
const MOVING = '.circle, .wave-layer, .stars-pan, .tile-bob'

// Where each element is drawn right now: its box, moved and stretched by its animations.
function boxes(locator) {
  return locator.evaluateAll((elements) =>
    elements.map((element) => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return { x, y, width, height }
    }),
  )
}

// How far a box has moved or changed size since before, in pixels.
function distance(before, after) {
  return Math.max(
    Math.abs(after.x - before.x),
    Math.abs(after.y - before.y),
    Math.abs(after.width - before.width),
    Math.abs(after.height - before.height),
  )
}

// The length of each animation on an element, in seconds: "9s, 7s" gives [9, 7].
function durations(locator) {
  return locator.evaluate((element) =>
    getComputedStyle(element).animationDuration.split(',').map(parseFloat),
  )
}

// Playwright cannot send the tab to the background, so the page is told it is hidden.
function setTabHidden(page, isHidden) {
  return page.evaluate((hidden) => {
    Object.defineProperty(document, 'hidden', {
      value: hidden,
      configurable: true,
    })
    document.dispatchEvent(new Event('visibilitychange'))
  }, isHidden)
}

test.describe('with motion allowed', () => {
  test.use({ reducedMotion: 'no-preference' })

  test('the waves and the circles visibly move within 3 seconds, without touching the page', async ({
    page,
  }) => {
    await page.goto('./')
    const waves = page.locator('.wave-layer')
    const circles = page.locator('.circle')
    // Three layers in each of the two waves: under the banner and over the footer. (The offers
    // band adds two more while there are offers.)
    await expect(waves).toHaveCount(6)
    await expect(circles).not.toHaveCount(0)

    for (const movers of [waves, circles]) {
      const before = await boxes(movers)
      // Every single one has moved by more than 20px.
      await expect
        .poll(
          async () => {
            const after = await boxes(movers)
            return Math.min(
              ...after.map((box, index) => distance(before[index], box)),
            )
          },
          { timeout: 3000 },
        )
        .toBeGreaterThan(20)
    }
  })

  test('the waves slide in 6 to 12 s, and the circles of the hero loop in 8 to 20 s', async ({
    page,
  }) => {
    await page.goto('./')

    for (const layer of await page.locator('.wave-layer').all()) {
      const [slide] = await durations(layer)
      expect(slide).toBeGreaterThanOrEqual(6)
      expect(slide).toBeLessThanOrEqual(12)
    }

    // The motion stays in the hero: the catalog behind it is a clean white page.
    await expect(page.locator('.circle:not(#home .circle)')).toHaveCount(0)
    const heroCircles = page.locator('#home .circle')
    await expect(heroCircles).not.toHaveCount(0)
    await expect(page.locator('#home .circle-grow')).not.toHaveCount(0)
    // A swing goes there and back, so one loop takes twice its time.
    for (const circle of await heroCircles.all()) {
      const [x, y] = await durations(circle)
      for (const swing of [x, y]) {
        expect(swing * 2).toBeGreaterThanOrEqual(8)
        expect(swing * 2).toBeLessThanOrEqual(20)
      }
    }
  })

  test('the whole background stops while the tab is hidden, and moves again after', async ({
    page,
  }) => {
    await page.goto('./')
    const moving = page.locator(MOVING)
    // The hero photos fade and rise in once; that entrance is not part of the background.
    await expect
      .poll(() =>
        page
          .locator('#home .reveal')
          .evaluateAll((frames) =>
            frames.every(
              (frame) =>
                frame.dataset.revealed && frame.getAnimations().length === 0,
            ),
          ),
      )
      .toBe(true)

    await setTabHidden(page, true)
    for (const element of await moving.all()) {
      await expect(element).toHaveCSS(
        'animation-play-state',
        /^paused(, paused)*$/,
      )
    }
    const before = await boxes(moving)
    // Nothing to wait for when checking that nothing moves, so this waits half a second.
    await page.waitForTimeout(500)
    const after = await boxes(moving)
    after.forEach((box, index) => {
      expect(distance(before[index], box)).toBeLessThan(0.5)
    })

    await setTabHidden(page, false)
    for (const element of await moving.all()) {
      await expect(element).toHaveCSS(
        'animation-play-state',
        /^running(, running)*$/,
      )
    }
  })
})

test('visitors who ask for less motion get a still background', async ({
  page,
}) => {
  // playwright.config.js asks for reduced motion in every test.
  await page.goto('./')

  for (const element of await page.locator(MOVING).all()) {
    await expect(element).toHaveCSS('animation-name', 'none')
  }
})
