import { readdirSync, readFileSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { nameKey } from '../scripts/sources/stock-report/branchItems.js'
import { categoryHash } from '../src/lib/routes.js'
import {
  categories,
  findLowContrastText,
  openSite,
  photoCredits,
  products,
  rawCategoryProducts,
  store,
  texts,
  tokenColor,
  withPhoto,
} from './helpers.js'
import { expect, test } from './test.js'

// The product photos: their files, their credits, the credits page, and the category pictures
// that stand in for them.

const t = texts.ar
const MAX_PHOTO_BYTES = 40 * 1024
const MAX_FOLDER_BYTES = 15 * 1024 * 1024
const PHOTO_FOLDER = new URL('../public/images/products/', import.meta.url)
// The open databases photos may come from: their name in photo-credits.json, the key of their
// texts under `credits`, and their website (the product pages are on the same site).
const OPEN_SOURCES = [
  {
    name: 'Open Food Facts',
    key: 'openFoodFacts',
    site: 'https://world.openfoodfacts.org',
  },
  {
    name: 'Open Beauty Facts',
    key: 'openBeautyFacts',
    site: 'https://world.openbeautyfacts.org',
  },
  {
    name: 'Open Products Facts',
    key: 'openProductsFacts',
    site: 'https://world.openproductsfacts.org',
  },
]
// The store's own photos of featured products. The original stays in photos/featured/ on Ahmed's
// computer (git-ignored); only the finished WebP file is committed.
const OWN_PHOTO = 'Bayariq Al Khair (own photo)'

// Every product in every branch.
const allProducts = categories.flatMap((category) =>
  rawCategoryProducts(category.id),
)
const withoutPhoto = products.find((product) => !product.image)

// The first card of a product: on the home page it can be in two rows (featured and its category).
function productCard(page, product) {
  return page
    .locator('main')
    .getByRole('article')
    .filter({
      has: page.getByRole('heading', { name: product.name, exact: true }),
    })
    .first()
}

test('every photo used on the site is in photo-credits.json, and every credited photo is kept', () => {
  const credited = photoCredits.map((photo) => photo.productId).sort()
  const used = allProducts.filter((product) => product.image)
  expect(credited.length).toBeGreaterThan(200)
  expect(new Set(credited).size).toBe(credited.length)
  expect(used.length).toBeGreaterThan(300)
  for (const product of used) expect(credited).toContain(product.id)
  // A few photos are of products no branch sells any more: their files stay.
  expect(credited.length - used.length).toBeLessThan(40)
  expect(
    readdirSync(PHOTO_FOLDER)
      .map((file) => file.replace('.webp', ''))
      .sort(),
  ).toEqual(credited)
  for (const product of used) {
    expect(product.image).toBe(`images/products/${product.id}.webp`)
  }
})

test('every credit names the product, the source and (for open databases) the license, and no source is another store', () => {
  // The products that show a photo.
  const nameOf = Object.fromEntries(
    allProducts
      .filter((product) => product.image)
      .map((product) => [product.id, product.name]),
  )
  for (const photo of photoCredits) {
    // A photo shows only on the product it was taken of: the same name, without the carton count.
    if (nameOf[photo.productId]) {
      expect(nameKey(photo.productName), photo.productId).toBe(
        nameKey(nameOf[photo.productId]),
      )
    }
    if (photo.sourceName === OWN_PHOTO) {
      // The store's own photo: no website and no license, only where the original is.
      expect(photo.originalUrl, photo.productId).toMatch(
        /^photos\/featured\/[^/]+\.(jpe?g|png|webp|heic)$/i,
      )
      expect(photo.sourceUrl, photo.productId).toBeUndefined()
      expect(photo.license, photo.productId).toBeUndefined()
      continue
    }
    expect(photo.sourceName, photo.productId).toMatch(/\S/)
    expect(photo.sourceUrl, photo.productId).toMatch(/^https:\/\//)
    expect(photo.originalUrl, photo.productId).toMatch(/^https:\/\//)
    expect(photo.sourceUrl).not.toMatch(
      /danube|carrefour|tamimi|panda|othaim|lulu|nana|ninja|amazon|noon/i,
    )
    // Only openly licensed photos. A manufacturer's photo (all rights reserved) needs the
    // company's permission first.
    const source = OPEN_SOURCES.find((open) => open.name === photo.sourceName)
    expect(source, photo.productId).toBeDefined()
    expect(photo.license, photo.productId).toBe('CC BY-SA 3.0')
    expect(photo.sourceUrl, photo.productId).toMatch(
      new RegExp(`^${source.site.replaceAll('.', '\\.')}/product/\\d{8,13}$`),
    )
  }
})

test('every product photo is a 400 × 400 WebP under 40 KB with no metadata, and the folder stays small', () => {
  let total = 0
  for (const file of readdirSync(PHOTO_FOLDER)) {
    expect(file).toMatch(/^\d+\.webp$/)
    const url = new URL(file, PHOTO_FOLDER)
    const { size } = statSync(url)
    expect(size, file).toBeLessThan(MAX_PHOTO_BYTES)
    total += size

    // A simple WebP file ("VP8 ") stores its width and height, 14 bits each, at bytes 26 and 28.
    const image = readFileSync(url)
    expect(image.toString('latin1', 0, 4), file).toBe('RIFF')
    expect(image.toString('latin1', 8, 16), file).toBe('WEBPVP8 ')
    expect(image.readUInt16LE(26) & 0x3fff, file).toBe(400)
    expect(image.readUInt16LE(28) & 0x3fff, file).toBe(400)

    // Nothing but the picture: the file is that one "VP8 " chunk (its size at byte 16, padded to
    // an even number), so there is no room for EXIF (camera, GPS location), XMP or color profiles.
    const chunkSize = image.readUInt32LE(16)
    expect(20 + chunkSize + (chunkSize % 2), file).toBe(size)
  }
  expect(total).toBeLessThan(MAX_FOLDER_BYTES)
})

test('a product with a photo shows it, lazy-loaded and with the product name as alt text', async ({
  page,
}) => {
  await page.goto(`./${categoryHash(withPhoto.category)}`)
  const photo = productCard(page, withPhoto).locator('img')

  await expect(photo).toHaveAttribute('alt', withPhoto.name)
  await expect(photo).toHaveAttribute('loading', 'lazy')
  await photo.scrollIntoViewIfNeeded()
  await expect
    .poll(() => photo.evaluate((image) => image.complete && image.naturalWidth))
    .toBe(400)
})

test.describe('with motion allowed', () => {
  test.use({ reducedMotion: 'no-preference' })

  test('a product photo pulses softly until it has loaded', async ({
    page,
  }) => {
    let releasePhoto
    const photoHeld = new Promise((resolve) => (releasePhoto = resolve))
    await page.route('**/images/products/*.webp', async (route) => {
      await photoHeld
      await route.continue()
    })
    await page.goto(`./${categoryHash(withPhoto.category)}`)
    const photo = productCard(page, withPhoto).locator('img')
    await photo.scrollIntoViewIfNeeded()

    await expect(photo).toHaveCSS('animation-name', 'pulse')
    releasePhoto()
    await expect(photo).toHaveCSS('animation-name', 'none')
  })
})

test('a product photo that fails to load is replaced by a drawing, never an empty box', async ({
  page,
}) => {
  await page.route('**/images/products/*.webp', (route) => route.abort())
  await page.goto(`./${categoryHash(withPhoto.category)}`)
  const card = productCard(page, withPhoto).first()
  await card.scrollIntoViewIfNeeded()

  await expect(card.locator('img')).toHaveCount(0)
  await expect(card.locator('svg[viewBox="0 0 64 64"]')).toBeVisible()
})

for (const theme of ['light', 'dark']) {
  test.describe(`${theme} mode`, () => {
    test.use({ colorScheme: theme })

    test('a product without a photo shows a light grey drawing on a neutral tile', async ({
      page,
    }) => {
      await page.goto('./')
      const card = productCard(page, withoutPhoto).first()
      await card.scrollIntoViewIfNeeded()
      const picture = card.locator('svg[viewBox="0 0 64 64"]')
      const tile = picture.locator('..')

      await expect(card.locator('img')).toHaveCount(0)
      await expect(picture).toBeVisible()
      await expect(tile).toHaveCSS(
        'background-color',
        await tokenColor(page, 'placeholder'),
      )
      // Grey, not green: the drawing takes the muted text color, and is see-through.
      await expect(tile).toHaveCSS('color', await tokenColor(page, 'muted'))
      await expect(picture).toHaveCSS('opacity', '0.7')
    })
  })
}

test('the drawing follows what the name says: rice and sugar get a sack, tea a mug, and a vague name a plain box', async ({
  page,
}) => {
  // The same drawing for the same kind of product, and a different one for another kind.
  const drawingOf = async (product) => {
    await page.goto(`./#/product/${product.id}?category=${product.category}`)
    return page.locator('main svg[viewBox="0 0 64 64"]').first().innerHTML()
  }
  const grains = allProducts.filter((product) => !product.image)
  const rice = grains.find(
    (product) =>
      product.name.startsWith('رز ') && product.category === 'tea-coffee',
  )
  const sugar = grains.find((product) => product.name.startsWith('سكر '))
  const tea = grains.find(
    (product) =>
      product.name.startsWith('شاي ') && product.category === 'tea-coffee',
  )
  const plate = grains.find((product) => product.name.startsWith('صحون '))
  const vague = grains.find((product) => product.name.startsWith('طقم '))

  const sack = await drawingOf(rice)
  expect(await drawingOf(sugar)).toBe(sack)
  expect(await drawingOf(tea)).not.toBe(sack)
  // Rice and tea share a category, but never a drawing.
  expect(rice.category).toBe(tea.category)
  expect(await drawingOf(plate)).toBe(await drawingOf(vague))
})

test('the footer links to the photo credits page, and the page links back', async ({
  page,
}) => {
  await page.goto('./')
  await page
    .locator('footer')
    .getByRole('link', { name: t.footer.photoCredits })
    .click()

  await expect(page).toHaveURL(/photo-credits\.html$/)
  await expect(page).toHaveTitle(t.meta.creditsTitle)
  await page.getByRole('link', { name: t.credits.back }).click()
  await expect(page.locator('main h1')).toHaveText(store.name_ar)
})

for (const language of ['ar', 'en']) {
  for (const width of [360, 1280]) {
    test(`the credits page lists every photo with its source and license (${language}, ${width}px)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 800 })
      const errors = await openSite(page, language, './photo-credits.html')
      const { credits } = texts[language]
      await expect(page.getByRole('heading', { level: 1 })).toHaveText(
        credits.title,
      )
      await expect(page.getByRole('listitem')).toHaveCount(photoCredits.length)

      // One group per open database, with its own photos.
      for (const source of OPEN_SOURCES) {
        const own = photoCredits.filter(
          (photo) => photo.sourceName === source.name,
        )
        expect(own.length, source.name).toBeGreaterThan(0)
        const section = page.getByRole('region', {
          name: credits[source.key].title,
        })
        await expect(section.getByRole('listitem')).toHaveCount(own.length)
        await expect(section.getByRole('listitem').first()).toContainText(
          'CC BY-SA 3.0',
        )
        // What the license asks for: the author, the license with its link, and the changes.
        await expect(section).toContainText(credits[source.key].text)
        await expect(section).toContainText(credits.changes)
        for (const [name, url] of [
          [credits[source.key].site, source.site],
          [credits.license, 'https://creativecommons.org/licenses/by-sa/3.0/'],
          [
            credits.dataLicense,
            'https://opendatacommons.org/licenses/odbl/1-0/',
          ],
        ]) {
          await expect(
            section.getByRole('link', { name, exact: true }),
          ).toHaveAttribute('href', url)
        }
      }
      // The store's own photos have a group only once there are some.
      const ownPhotos = photoCredits.filter(
        (photo) => photo.sourceName === OWN_PHOTO,
      )
      await expect(
        page
          .getByRole('region', { name: credits.ownPhotos.title })
          .getByRole('listitem'),
      ).toHaveCount(ownPhotos.length)
      // No photos from manufacturers' websites, so no empty group for them.
      await expect(
        page.getByRole('heading', { name: credits.makers.title }),
      ).toHaveCount(0)

      // Every photo from a website links to its page there (own photos have no link).
      const links = await page
        .getByRole('listitem')
        .getByRole('link')
        .evaluateAll((list) => list.map((link) => link.getAttribute('href')))
      expect([...links].sort()).toEqual(
        photoCredits
          .filter((photo) => photo.sourceUrl)
          .map((photo) => photo.sourceUrl)
          .sort(),
      )

      const hasSidewaysScroll = await page.evaluate(
        () =>
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth,
      )
      expect(hasSidewaysScroll).toBe(false)
      expect(errors).toEqual([])
    })
  }
}

// Until the store's own photos are in photo-credits.json, this test gives the page a list with one
// of them (on a product without a photo) next to one Open Food Facts photo.
for (const language of ['ar', 'en']) {
  test(`the store's own photos get their own group, credited without a link or license (${language})`, async ({
    page,
  }) => {
    const openPhoto = photoCredits.find(
      (photo) => photo.sourceName === 'Open Food Facts',
    )
    const ownPhoto = {
      productId: withoutPhoto.id,
      productName: withoutPhoto.name,
      sourceName: OWN_PHOTO,
      originalUrl: 'photos/featured/example.jpg',
    }
    await page.route('**/data/photo-credits.json', (route) =>
      route.fulfill({ json: [ownPhoto, openPhoto] }),
    )
    // Its picture: any product photo will do.
    await page.route(`**/images/products/${ownPhoto.productId}.webp`, (route) =>
      route.fulfill({
        path: fileURLToPath(
          new URL(`${openPhoto.productId}.webp`, PHOTO_FOLDER),
        ),
      }),
    )
    const errors = await openSite(page, language, './photo-credits.html')
    const { credits } = texts[language]

    const section = page.getByRole('region', {
      name: credits.ownPhotos.title,
    })
    await expect(section).toContainText(credits.ownPhotos.text)
    const card = section.getByRole('listitem')
    await expect(card).toHaveCount(1)
    await expect(card).toContainText(ownPhoto.productName)
    await expect(card).toContainText(
      `${credits.source}: ${credits.ownPhotos.source}`,
    )
    await expect(card.getByRole('link')).toHaveCount(0)
    await expect(card).not.toContainText('CC BY-SA')
    await expect(card).not.toContainText(credits.allRightsReserved)
    await card.locator('img').scrollIntoViewIfNeeded()
    await expect(card.locator('img')).toHaveJSProperty('naturalWidth', 400)
    expect(await findLowContrastText(page)).toEqual([])
    await page.screenshot({ path: `screenshots/credits-own-${language}.png` })

    // The Open Food Facts photo keeps its group, and an own photo is not a manufacturer's.
    await expect(
      page
        .getByRole('region', { name: credits.openFoodFacts.title })
        .getByRole('listitem'),
    ).toHaveCount(1)
    await expect(
      page.getByRole('heading', { name: credits.makers.title }),
    ).toHaveCount(0)
    expect(errors).toEqual([])
  })
}

for (const theme of ['light', 'dark']) {
  test.describe(`credits page, ${theme} mode`, () => {
    test.use({ colorScheme: theme })

    test('all text is AA, and the language and theme buttons work', async ({
      page,
    }) => {
      await page.goto('./photo-credits.html')
      await expect(page.getByRole('listitem').first()).toBeVisible()
      expect(await findLowContrastText(page)).toEqual([])
      await page.screenshot({ path: `screenshots/credits-${theme}.png` })

      await page.getByRole('button', { name: t.switchLanguage }).click()
      await expect(page.locator('html')).toHaveAttribute('dir', 'ltr')
      await expect(page).toHaveTitle(texts.en.meta.creditsTitle)
      await page.getByRole('button', { name: texts.en.darkMode }).click()
      await expect(page.locator('html')).toHaveClass(
        theme === 'light' ? /dark/ : /^(?!.*dark)/,
      )
    })
  })
}

test('if the credits cannot be loaded, the page says so', async ({ page }) => {
  await page.route('**/photo-credits.json', (route) => route.abort())
  await page.goto('./photo-credits.html')
  await expect(page.getByRole('alert')).toContainText(t.credits.loadFailed)
})
