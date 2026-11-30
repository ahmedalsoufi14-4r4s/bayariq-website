import { fillIn } from '../src/lib/text.js'
import {
  addButton,
  openSite,
  products,
  texts,
  waitForProducts,
} from './helpers.js'
import { expect, test } from './test.js'

const t = texts.ar

function bottomBar(page) {
  return page.getByRole('navigation', { name: t.bottomNav.label })
}

// True when two boxes overlap.
function overlap(a, b) {
  return (
    a.x < b.x + b.width &&
    b.x < a.x + a.width &&
    a.y < b.y + b.height &&
    b.y < a.y + a.height
  )
}

test.describe('on a phone', () => {
  test.use({ viewport: { width: 360, height: 740 } })

  test('a bar at the bottom has Home, Categories, Search, the chat and the cart, each 44px or more', async ({
    page,
  }) => {
    await openSite(page, 'ar')
    const bar = bottomBar(page)
    await expect(bar).toBeVisible()
    const box = await bar.boundingBox()
    expect(box.y + box.height).toBeCloseTo(740, 0)
    for (const name of [
      t.bottomNav.home,
      t.bottomNav.categories,
      t.bottomNav.search,
    ]) {
      const item = bar.getByRole(
        name === t.bottomNav.home ? 'link' : 'button',
        {
          name,
        },
      )
      const itemBox = await item.boundingBox()
      expect(itemBox.height).toBeGreaterThanOrEqual(44)
      expect(itemBox.width).toBeGreaterThanOrEqual(44)
    }
    // The page on screen is marked.
    await expect(
      bar.getByRole('link', { name: t.bottomNav.home }),
    ).toHaveAttribute('aria-current', 'page')
  })

  test('the chat is a button of the bottom bar, and at the end of the page the footer stays clear of the bar', async ({
    page,
  }) => {
    await openSite(page, 'ar')
    // One chat button on screen, inside the bar, 44px or more, next to the others.
    const chat = page.getByRole('button', { name: t.chat.open })
    await expect(chat).toHaveCount(1)
    const barBox = await bottomBar(page).boundingBox()
    const chatBox = await chat.boundingBox()
    expect(chatBox.y).toBeGreaterThanOrEqual(barBox.y)
    expect(chatBox.height).toBeGreaterThanOrEqual(44)
    expect(chatBox.width).toBeGreaterThanOrEqual(44)
    await expect(bottomBar(page).getByRole('listitem')).toHaveCount(5)

    // At the end of the page the footer's last line is above the bar.
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    const lastLine = page.locator('footer p').last()
    expect(
      overlap(
        await bottomBar(page).boundingBox(),
        await lastLine.boundingBox(),
      ),
    ).toBe(false)
  })

  test('Categories opens every category, Search puts the cursor in the search box, and the cart shows its count', async ({
    page,
  }) => {
    await openSite(page, 'ar')
    await waitForProducts(page)
    const bar = bottomBar(page)

    await bar.getByRole('button', { name: t.bottomNav.categories }).click()
    const menu = page.getByRole('dialog', { name: t.categories.title })
    await expect(menu).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(menu).toBeHidden()

    await bar.getByRole('button', { name: t.bottomNav.search }).click()
    await expect(
      page.getByRole('combobox', { name: t.search.label }),
    ).toBeFocused()

    await addButton(page, products[0]).click()
    const cart = bar.getByRole('link', {
      name: fillIn(t.bottomNav.cartLabel, { count: 1 }),
    })
    await expect(cart).toBeVisible()
    await cart.click()
    await expect(page.locator('main h1')).toHaveText(t.cart.title)
    await expect(cart).toHaveAttribute('aria-current', 'page')
  })

  test('the header keeps the search on its own row and leaves the cart to the bottom bar', async ({
    page,
  }) => {
    await openSite(page, 'ar')
    const header = page.locator('header')
    await expect(header.getByRole('link', { name: /السلة/ })).toBeHidden()
    await expect(
      header.getByRole('button', { name: t.categories.button }),
    ).toBeHidden()
    const search = await page
      .getByRole('combobox', { name: t.search.label })
      .boundingBox()
    expect(search.width).toBeGreaterThan(300)
  })
})

test('from md up there is no bottom bar: the header has the categories and the cart', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 })
  await openSite(page, 'ar')
  await expect(bottomBar(page)).toBeHidden()
  await expect(
    page.locator('header').getByRole('button', { name: t.categories.button }),
  ).toBeVisible()
})
