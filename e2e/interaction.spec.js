import { categoryHash, productHash } from '../src/lib/routes.js'
import { expect, test } from './test.js'
import {
  addButton,
  categories,
  fillCart,
  openSite,
  products,
  store,
  texts,
  tokenColor,
  waitForProducts,
} from './helpers.js'

const t = texts.ar
const [first, second] = products

// Waits until a card has finished fading in (see reveal.js, on the card or on its list item),
// so it does not rise away from under the mouse or the finger.
function waitUntilStill(card) {
  return expect
    .poll(() =>
      card.evaluate((element) =>
        [element, element.parentElement].every(
          (node) => node.getAnimations().length === 0,
        ),
      ),
    )
    .toBe(true)
}

// How visible the glow around a card is: "0" (hidden) to "1".
function glowOpacity(card) {
  return card.evaluate(
    (element) => getComputedStyle(element, '::before').opacity,
  )
}

// The mouse cursor shown 12px inside the card's top-left corner.
async function cursorInCorner(page, card) {
  const box = await card.boundingBox()
  return page.evaluate(
    ({ x, y }) => getComputedStyle(document.elementFromPoint(x, y)).cursor,
    { x: box.x + 12, y: box.y + 12 },
  )
}

// A box that is not a link or a button: the first part of the delivery page.
function infoCard(page) {
  return page.locator('main section.card').first()
}

test('the search box reacts to focus, and shows a clear button while it has text', async ({
  page,
}) => {
  await page.goto('./')
  const search = page.getByRole('combobox', { name: t.search.label })
  const searchIcon = page.locator('#site-search ~ svg').first()
  await search.focus()
  // On focus a soft ring appears around the white box and the icon turns green.
  await expect(search).toHaveCSS('box-shadow', /0px 0px 0px 4px/)
  await expect(searchIcon).toHaveCSS(
    'color',
    await tokenColor(page, 'main-ink'),
  )

  const clear = page.getByRole('button', { name: t.search.clear })
  await expect(clear).toHaveCount(0)
  await search.fill('zzzz')
  await expect(clear).toBeVisible()
})

test('at 360px the header, bars, cards, steppers and cart controls are at least 44px for fingers', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 })
  await openSite(page, 'ar', `./${categoryHash('dairy')}`)
  await waitForProducts(page)
  const dairy = products.find((product) => product.category === 'dairy')
  await addButton(page, dairy).click()

  const targets = [
    ...(await page.locator('header').getByRole('button').all()),
    ...(await page.locator('header').getByRole('link').all()),
    page.getByRole('combobox', { name: t.search.label }),
    ...(await page.locator('header + div').getByRole('button').all()),
    ...(await page
      .getByRole('navigation', { name: t.bottomNav.label })
      .locator('a, button')
      .all()),
    ...(await page
      .getByRole('navigation', { name: t.breadcrumbs.label })
      .getByRole('link')
      .all()),
    ...(await page.locator('main article button').all()),
  ]

  await page.goto('./#/cart')
  const form = page.getByRole('form', { name: t.order.title })
  targets.push(
    page.getByRole('button', { name: `${t.cart.increase} ${dairy.name}` }),
    page.getByRole('button', { name: `${t.cart.decrease} ${dairy.name}` }),
    page.getByRole('button', { name: `${t.cart.remove} ${dairy.name}` }),
    page.getByRole('button', { name: t.cart.clear }),
    form.getByRole('button', { name: t.branchBar.change }),
    ...(await form
      .locator('label')
      .filter({ has: page.getByRole('radio') })
      .all()),
    ...(await form.getByRole('textbox').all()),
  )
  for (const target of targets) {
    if (!(await target.isVisible())) continue
    const { width, height } = await target.boundingBox()
    const name = await target.evaluate(
      (element) => element.getAttribute('aria-label') || element.textContent,
    )
    expect(Math.min(width, height), name).toBeGreaterThanOrEqual(44)
  }
})

test.describe('with motion allowed', () => {
  test.use({ reducedMotion: 'no-preference' })

  test('icon buttons move their icon on hover: the moon tilts, the cart rocks, close, plus and minus turn', async ({
    page,
  }) => {
    await page.goto('./')
    await waitForProducts(page)
    const themeButton = page.getByRole('button', { name: t.darkMode })
    await themeButton.hover()
    await expect(themeButton.locator('svg')).toHaveCSS('rotate', '-12deg')

    const cart = page.locator('header').getByRole('link', { name: /السلة/ })
    await cart.hover()
    await expect(cart.locator('svg')).toHaveCSS('animation-name', 'wiggle')

    // The card's "+" turns a quarter; once added, the stepper's plus and minus turn.
    const add = addButton(page, first)
    await add.hover()
    await expect(add.locator('svg')).toHaveCSS('rotate', '90deg')
    await add.click()
    const plus = page
      .locator('main')
      .getByRole('button', { name: `${t.cart.increase} ${first.name}` })
      .first()
    await plus.hover()
    await expect(plus.locator('svg')).toHaveCSS('rotate', '90deg')
    const minus = page
      .locator('main')
      .getByRole('button', { name: `${t.cart.decrease} ${first.name}` })
      .first()
    await minus.hover()
    await expect(minus.locator('svg')).toHaveCSS('rotate', '180deg')

    await page
      .locator('header')
      .getByRole('button', { name: t.categories.button })
      .click()
    const menu = page.getByRole('dialog', { name: t.categories.title })
    await expect
      .poll(() => menu.evaluate((element) => element.getAnimations().length))
      .toBe(0)
    const close = menu.getByRole('button', { name: t.categories.close })
    await close.hover()
    await expect(close.locator('svg')).toHaveCSS('rotate', '90deg')

    // A category row lights up and its icon rocks.
    const row = menu.getByRole('link').first()
    await row.hover()
    await expect(row.locator('svg').first()).toHaveCSS(
      'animation-name',
      'wiggle',
    )
    await expect(row).toHaveCSS(
      'background-color',
      await tokenColor(page, 'main-soft'),
    )
  })

  test('text buttons, delivery choices and the footer Help shrink a little while pressed', async ({
    page,
  }) => {
    await fillCart(page, [
      { product: first, quantity: 1 },
      { product: second, quantity: 1 },
    ])
    await openSite(page, 'ar', './#/cart')
    const form = page.getByRole('form', { name: t.order.title })

    // Each one is pressed, checked while held, then let go, which clicks it. The order keeps
    // the clicks harmless: pickup is chosen, one product is removed, then the cart is emptied.
    const pressed = [
      [
        form.locator('label').filter({ hasText: t.order.message.pickup }),
        '0.98',
      ],
      [
        page.getByRole('button', { name: `${t.cart.remove} ${first.name}` }),
        '0.95',
      ],
      [page.getByRole('button', { name: t.cart.clear }), '0.95'],
    ]
    for (const [target, scale] of pressed) {
      await target.hover()
      await page.mouse.down()
      await expect(target).toHaveCSS('scale', scale)
      // A choice also lights up while pressed, so a tap on a phone shows.
      if (scale === '0.98') {
        await expect(target).toHaveCSS(
          'background-color',
          await tokenColor(page, 'main-soft'),
        )
      }
      await page.mouse.up()
    }

    // Help starts the tour when clicked, so the mouse leaves before it is let go.
    const help = page
      .locator('footer')
      .getByRole('button', { name: t.branchBar.help })
    await help.hover()
    await page.mouse.down()
    await expect(help).toHaveCSS('scale', '0.95')
    await page.mouse.move(0, 0)
    await page.mouse.up()
  })

  test('a red button sweeps a soft light across from the start side on hover', async ({
    page,
  }) => {
    await openSite(page, 'ar', `./${productHash(first)}`)
    const button = page.getByRole('button', { name: t.cart.add, exact: true })
    const light = () =>
      button.evaluate(
        (element) => getComputedStyle(element, '::before').translate,
      )
    // In Arabic the start side is on the right, so the light waits there and crosses to the left.
    expect(await light()).toBe('100%')
    await button.hover()
    await expect.poll(light).toBe('-100%')
  })

  test('every kind of card lifts, tilts and glows under the pointer; links show a hand, boxes move their icon', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 1100 })
    const cards = []
    await page.goto('./')
    await waitForProducts(page)
    // Clickable: a category tile and a product card.
    cards.push(
      [
        page
          .getByRole('region', { name: t.home.categories })
          .locator('.card')
          .first(),
        'link',
      ],
      [
        page
          .locator('main article.card')
          .filter({ hasText: first.name })
          .first(),
        'product',
      ],
    )
    for (const [card, kind] of cards) {
      await card.scrollIntoViewIfNeeded()
      await waitUntilStill(card)
      await card.hover()
      await expect(card).toHaveCSS('translate', '0px -6px')
      await expect(card).toHaveCSS('rotate', '-0.75deg')
      await expect.poll(() => glowOpacity(card)).toBe('1')
      expect(await cursorInCorner(page, card)).toBe('pointer')
      if (kind === 'product') {
        await expect(
          card.locator('[class*="group-hover:scale-105"]'),
        ).toHaveCSS('scale', '1.05')
      }
    }

    // Not clickable: a box of an info page, a branch card and the empty cart. Their icon moves,
    // and the pointer stays an arrow, without underline.
    for (const [address, card] of [
      ['./#/delivery', () => infoCard(page)],
      ['./#/branches', () => page.locator('main article.card').first()],
      ['./#/cart', () => page.locator('main .card').first()],
    ]) {
      await page.goto(address)
      const box = card()
      await box.scrollIntoViewIfNeeded()
      await waitUntilStill(box)
      await box.hover()
      await expect(box).toHaveCSS('translate', '0px -6px')
      await expect.poll(() => glowOpacity(box)).toBe('1')
      await expect(
        box.locator('[class*="card-active:"]').first(),
      ).not.toHaveCSS('animation-name', 'none')
      expect(await cursorInCorner(page, box)).toBe('auto')
      await expect(box).toHaveCSS('text-decoration-line', 'none')
    }
  })

  test('the logo reacts to the pointer', async ({ page }) => {
    await page.goto('./')
    const logo = page
      .locator('header')
      .getByRole('link', { name: store.name_ar, exact: true })
    await logo.hover()
    await expect(logo.locator('span').first()).toHaveCSS('rotate', '-6deg')
  })
})

test.describe('on a phone', () => {
  test.use({
    hasTouch: true,
    reducedMotion: 'no-preference',
    viewport: { width: 360, height: 800 },
  })

  test('a tap makes a card lift, glow and move its icon for a moment', async ({
    page,
  }) => {
    await page.clock.install()
    await page.goto('./#/delivery')
    const card = infoCard(page)
    await card.scrollIntoViewIfNeeded()
    await waitUntilStill(card)

    // From here the page's timers wait for the test, so "a moment" (700 ms in tapReaction.js)
    // lasts until the test moves the clock on, however busy the computer is.
    // CSS animations don't use these timers, so they still run.
    await page.clock.pauseAt(Date.now() + 1000)
    await card.tap()
    await expect(card).toHaveAttribute('data-tapped', '')
    await expect(card).toHaveCSS('translate', '0px -6px')
    await expect.poll(() => glowOpacity(card)).toBe('1')
    await expect(card.locator('[class*="card-active:"]').first()).not.toHaveCSS(
      'animation-name',
      'none',
    )

    // A moment later it settles back.
    await page.clock.runFor(800)
    await expect(card).not.toHaveAttribute('data-tapped')
    await expect(card).toHaveCSS('translate', 'none')
  })
})

test('radio choices in the order form light up under the pointer', async ({
  page,
}) => {
  await page.goto('./#/cart')
  const choice = page
    .getByRole('form', { name: t.order.title })
    .locator('label')
    .filter({ has: page.getByRole('radio') })
    .first()
  await choice.hover()
  await expect(choice).toHaveCSS(
    'background-color',
    await tokenColor(page, 'main-soft'),
  )
})

test('visitors who ask for less motion get still cards that only glow', async ({
  page,
}) => {
  // playwright.config.js asks for reduced motion in every test.
  await page.goto('./#/delivery')
  const card = infoCard(page)
  await card.hover()
  await expect.poll(() => glowOpacity(card)).toBe('1')
  await expect(card).toHaveCSS('translate', 'none')
  await expect(card).toHaveCSS('rotate', 'none')
  await expect(card.locator('[class*="card-active:"]').first()).toHaveCSS(
    'animation-name',
    'none',
  )
})

test('the categories in the menu are the ones of categories.json', () => {
  // 18, and the catch-all "منتجات متنوعة" for products no rule could place.
  expect(categories.length).toBe(19)
  expect(categories.at(-1).id).toBe('other')
})
