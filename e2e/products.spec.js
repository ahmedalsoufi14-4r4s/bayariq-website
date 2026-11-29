import { formatPrice } from '../src/lib/price.js'
import { filterProducts, prepareProducts } from '../src/lib/productSearch.js'
import { categoryHash, productHash, searchHash } from '../src/lib/routes.js'
import { fillIn } from '../src/lib/text.js'
import {
  addButton,
  categories,
  categoryProducts,
  openSite,
  products,
  rawCategoryProducts,
  texts,
  waitForProducts,
  withPhoto,
} from './helpers.js'
import { expect, test } from './test.js'

const t = texts.ar
const PAGE_SIZE = 24
const allProducts = prepareProducts(
  categories.flatMap(({ id }) => categoryProducts(id)),
)

// Product cards: the articles whose name is a product name (in Arabic, see ProductName.jsx).
function productCards(page) {
  return page.locator('main article:has(h3 bdi[lang="ar"])')
}

function cardTitles(page) {
  return productCards(page).locator('h3')
}

// The product files the page has asked for so far, like "catalog" and "products/dairy".
function recordDataFiles(page) {
  const files = []
  page.on('request', (request) => {
    const match = request.url().match(/\/data\/(.+)\.json$/)
    if (match) files.push(match[1])
  })
  return files
}

test('a category page shows its count, its featured products first, a breadcrumb trail, and more products on demand', async ({
  page,
}) => {
  const dairy = categories.find(({ id }) => id === 'dairy')
  const list = categoryProducts('dairy')
  await openSite(page, 'ar', `./${categoryHash('dairy')}`)

  await expect(page.locator('main h1')).toHaveText(dairy.name_ar)
  await expect(
    page.getByText(fillIn(t.listing.count, { count: list.length })),
  ).toBeVisible()
  const trail = page.getByRole('navigation', { name: t.breadcrumbs.label })
  await expect(
    trail.getByRole('link', { name: t.breadcrumbs.home }),
  ).toBeVisible()
  await expect(trail.locator('[aria-current="page"]')).toHaveText(dairy.name_ar)

  await expect(productCards(page)).toHaveCount(PAGE_SIZE)
  const featured = products.filter((product) => product.category === 'dairy')
  for (const [index, product] of featured.entries()) {
    await expect(cardTitles(page).nth(index)).toHaveText(product.name)
  }
  await expect(
    page.getByText(
      fillIn(t.listing.shown, { shown: PAGE_SIZE, total: list.length }),
    ),
  ).toBeVisible()
  await page.getByRole('button', { name: t.listing.showMore }).click()
  await expect(productCards(page)).toHaveCount(PAGE_SIZE * 2)
})

test('products load one category at a time, and each category only once', async ({
  page,
}) => {
  const files = recordDataFiles(page)
  await openSite(page, 'ar', `./${categoryHash('dairy')}`)
  await waitForProducts(page)
  expect(files.toSorted()).toEqual(['catalog', 'products/dairy'])

  await page.goto(`./${categoryHash('frozen')}`)
  await waitForProducts(page)
  // A fresh page load asks for the catalog again; going back and forth does not.
  await page
    .getByRole('navigation', { name: t.breadcrumbs.label })
    .getByRole('link', { name: t.breadcrumbs.home })
    .click()
  await page.goBack()
  await waitForProducts(page)
  expect(files.filter((file) => file === 'products/frozen')).toHaveLength(1)
  expect(files).not.toContain('products/beverages')
})

test('the Attara category holds the spices, nuts, dates and herbs moved into it, in both languages', async ({
  page,
}) => {
  const attara = categories.find((category) => category.id === 'spices')
  expect(attara.name_ar).toBe('عطارة: بهارات ومكسرات وأعشاب')
  expect(attara.name_en).toBe('Attara: Spices, Nuts & Herbs')
  const names = rawCategoryProducts('spices').map((product) => product.name)
  // A date, a nut, a spice and a herb that came from other categories.
  for (const word of ['تمر سكري القصيم', 'كاجو', 'كمون', 'اكليل الجبل']) {
    expect(names.some((name) => name.includes(word))).toBe(true)
  }
  // False matches stay where they were.
  for (const word of ['لوزين', 'ايس كريم', 'شوكولات']) {
    expect(names.some((name) => name.includes(word))).toBe(false)
  }

  await openSite(page, 'en', `./${categoryHash('spices')}`)
  await expect(page.locator('main h1')).toHaveText(attara.name_en)
  await expect(productCards(page)).toHaveCount(PAGE_SIZE)
})

test('a search looks in every category, ignores Arabic letter variants and diacritics, and understands common English words', async ({
  page,
}) => {
  const files = recordDataFiles(page)
  const expected = filterProducts(allProducts, 'حليب المراعي').length
  for (const query of ['حليب المراعى', 'حَليب المراعي', 'Almarai MILK']) {
    await openSite(page, 'en', `./${searchHash(query)}`)
    await expect(
      page.getByText(fillIn(texts.en.listing.count, { count: expected }), {
        exact: true,
      }),
    ).toBeVisible()
  }
  for (const { id } of categories) expect(files).toContain(`products/${id}`)
})

test('a search with no match says so, and points to the box for items not on the list', async ({
  page,
}) => {
  await openSite(page, 'ar', `./${searchHash('zzzz')}`)
  await expect(page.getByText(t.searchPage.noResults)).toBeVisible()
  await expect(productCards(page)).toHaveCount(0)
})

test('product names stay in Arabic in the English version, and are marked as Arabic', async ({
  page,
}) => {
  await openSite(page, 'en')
  await waitForProducts(page)
  const name = cardTitles(page).first().locator('bdi')
  await expect(name).toHaveText(products[0].name)
  await expect(name).toHaveAttribute('lang', 'ar')
})

test('while a category loads, pulsing boxes show; when it fails, a message with a button that tries again', async ({
  page,
}) => {
  let release
  const held = new Promise((resolve) => (release = resolve))
  let fail = true
  await page.route('**/data/products/*.json', async (route) => {
    await held
    if (fail) await route.abort()
    else await route.continue()
  })
  await openSite(page, 'ar', `./${categoryHash('dairy')}`)
  await expect(page.getByText(t.products.loading)).toBeVisible()
  await expect(
    page.locator('main [class*="animate-pulse"]').first(),
  ).toBeVisible()

  release()
  await expect(page.getByRole('alert')).toContainText(t.products.loadFailed)
  fail = false
  await page.getByRole('button', { name: t.products.tryAgain }).click()
  await expect(productCards(page)).toHaveCount(PAGE_SIZE)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test('when the catalog does not load, the home page says so, with a button that tries again', async ({
  page,
}) => {
  let fail = true
  await page.route('**/data/catalog.json', (route) =>
    fail ? route.abort() : route.continue(),
  )
  await openSite(page, 'ar')
  await expect(page.getByRole('alert').first()).toContainText(
    t.products.loadFailed,
  )
  fail = false
  await page.getByRole('button', { name: t.products.tryAgain }).first().click()
  await waitForProducts(page)
  await expect(page.getByRole('alert')).toHaveCount(0)
})

test("a card's round + adds the product and turns into − 1 +, which goes back to + at zero", async ({
  page,
}) => {
  const [first] = products
  await openSite(page, 'ar')
  await addButton(page, first).click()
  const card = productCards(page).filter({ hasText: first.name }).first()
  const plus = card.getByRole('button', {
    name: `${t.cart.increase} ${first.name}`,
  })
  const minus = card.getByRole('button', {
    name: `${t.cart.decrease} ${first.name}`,
  })
  await expect(card.getByText('1', { exact: true })).toBeVisible()
  await plus.click()
  await expect(card.getByText('2', { exact: true })).toBeVisible()
  await minus.click()
  await minus.click()
  await expect(addButton(page, first)).toBeVisible()
  await expect(minus).toHaveCount(0)
})

test.describe('the product page', () => {
  const product = withPhoto

  test('shows the big picture, the name, the unit, the price with VAT, and adds the chosen quantity', async ({
    page,
  }) => {
    const errors = await openSite(page, 'ar', `./${productHash(product)}`)
    await expect(page.locator('main h1')).toHaveText(product.name)
    const photo = page.locator('main img').first()
    await expect(photo).toHaveAttribute('alt', product.name)
    expect((await photo.boundingBox()).width).toBeGreaterThan(300)
    await expect(
      page.getByText(t.products.units[product.unit]).first(),
    ).toBeVisible()
    await expect(
      page.getByText(formatPrice(product.price, t.currency)).first(),
    ).toBeVisible()
    await expect(page.getByText(t.productPage.vat)).toBeVisible()

    const details = page.locator('main > div > div').first()
    const minus = details.getByRole('button', {
      name: `${t.cart.decrease} ${product.name}`,
    })
    await expect(minus).toBeDisabled()
    await details
      .getByRole('button', { name: `${t.cart.increase} ${product.name}` })
      .click()
    await details
      .getByRole('button', { name: `${t.cart.increase} ${product.name}` })
      .click()
    await details.getByRole('button', { name: t.cart.add, exact: true }).click()
    await expect(
      page.getByText(fillIn(t.productPage.inCart, { count: 3 })),
    ).toBeVisible()
    await expect(
      page.getByRole('status').filter({ hasText: t.cart.added }),
    ).toHaveText(`${t.cart.added} ${product.name} (3)`)
    // The amount starts again at 1 for the next time.
    await expect(minus).toBeDisabled()
    await page.getByRole('link', { name: t.productPage.toCart }).click()
    await expect(page.locator('main h1')).toHaveText(t.cart.title)
    expect(errors).toEqual([])
  })

  test('the breadcrumb trail leads back to the category, and similar products are from the same category', async ({
    page,
  }) => {
    const category = categories.find(({ id }) => id === product.category)
    await openSite(page, 'ar', `./${productHash(product)}`)
    const similar = page.getByRole('list', { name: t.productPage.similar })
    await expect(similar.getByRole('article').first()).toBeVisible()
    const inCategory = new Set(
      categoryProducts(product.category).map((item) => item.name),
    )
    for (const name of await similar.locator('h3').allTextContents()) {
      expect(inCategory.has(name)).toBe(true)
      expect(name).not.toBe(product.name)
    }

    await page
      .getByRole('navigation', { name: t.breadcrumbs.label })
      .getByRole('link', { name: category.name_ar })
      .click()
    await expect(page.locator('main h1')).toHaveText(category.name_ar)
  })

  test('Share copies the link where the browser has no share sheet', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    // Desktop browsers without a share sheet: the link is copied instead.
    await page.addInitScript(() => {
      delete Navigator.prototype.share
    })
    await openSite(page, 'ar', `./${productHash(product)}`)
    await page.getByRole('button', { name: t.productPage.share }).click()
    await expect(page.getByText(t.productPage.copied)).toBeVisible()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      page.url(),
    )
  })
})
