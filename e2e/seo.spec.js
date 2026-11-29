import { expect, test } from './test.js'
import { hiddenBranches, openSite, store, texts } from './helpers.js'

const MAX_SHARE_IMAGE_BYTES = 200 * 1024

function metaContent(page, selector) {
  return page.locator(`head meta[${selector}]`).getAttribute('content')
}

// Most crawlers and link previews (WhatsApp, X, Facebook) do not run JavaScript,
// so these tests read the page exactly as the server sends it.
test.describe('without JavaScript', () => {
  test.use({ javaScriptEnabled: false })

  test('the page has an Arabic title, a description and its canonical address', async ({
    page,
  }) => {
    await page.goto('./')

    await expect(page).toHaveTitle(texts.ar.meta.title)
    expect(await metaContent(page, 'name="description"')).toMatch(/\S{10}/)
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
      'href',
      store.website,
    )
  })

  test('Open Graph tags describe the share card and point to the live site', async ({
    page,
  }) => {
    await page.goto('./')

    expect(await metaContent(page, 'property="og:title"')).toMatch(/\S/)
    expect(await metaContent(page, 'property="og:description"')).toMatch(/\S/)
    expect(await metaContent(page, 'property="og:url"')).toBe(store.website)
    expect(await metaContent(page, 'property="og:image"')).toBe(
      `${store.website}og-image.png`,
    )
    expect(await metaContent(page, 'name="twitter:card"')).toBe(
      'summary_large_image',
    )
  })

  test('the share image is a 1200 × 630 PNG under 200 KB', async ({ page }) => {
    const response = await page.request.get('./og-image.png')
    expect(response.ok()).toBe(true)
    expect(response.headers()['content-type']).toBe('image/png')

    const image = await response.body()
    expect(image.length).toBeLessThan(MAX_SHARE_IMAGE_BYTES)
    // A PNG file stores its width and height at bytes 16 and 20.
    expect(image.readUInt32BE(16)).toBe(1200)
    expect(image.readUInt32BE(20)).toBe(630)
  })

  test('the favicon and the iPhone icon load', async ({ page }) => {
    await page.goto('./')

    for (const rel of ['icon', 'apple-touch-icon']) {
      const href = await page
        .locator(`head link[rel="${rel}"]`)
        .getAttribute('href')
      const response = await page.request.get(new URL(href, page.url()).href)
      expect(response.ok(), rel).toBe(true)
      expect(response.headers()['content-type'], rel).toMatch(/^image\//)
    }
  })

  test('the description and the share text name every branch district', async ({
    page,
  }) => {
    await page.goto('./')
    const description = await metaContent(page, 'name="description"')
    const shareText = await metaContent(page, 'property="og:description"')

    for (const branch of store.branches) {
      expect(description).toContain(branch.district_ar)
      expect(shareText).toContain(branch.district_ar)
    }
    for (const branch of hiddenBranches) {
      expect(description).not.toContain(branch.district_ar)
      expect(shareText).not.toContain(branch.district_ar)
    }
    expect(store.branches).toHaveLength(4)
    expect(description).toContain('أربعة فروع')
    expect(shareText).toContain('أربعة فروع')
  })

  test('JSON-LD describes the store and each branch as a GroceryStore, without placeholders', async ({
    page,
  }) => {
    await page.goto('./')
    const json = await page
      .locator('script[type="application/ld+json"]')
      .textContent()
    const graph = JSON.parse(json)['@graph']
    const organization = graph.find((item) => item['@type'] === 'Organization')
    const branches = graph.filter((item) => item['@type'] === 'GroceryStore')

    expect(organization.name).toBe(store.name_ar)
    expect(organization.url).toBe(store.website)
    expect(organization.legalName).toBe('شركة بيارق التوفيق التجارية')
    expect(organization.vatID).toBe('311062246800003')
    expect(branches.at(-1).name).toBe(
      'أسواق بيارق التوفيق التجارية - فرع الحرازات',
    )
    expect(branches.map((branch) => branch.name)).toEqual(
      store.branches.map(
        (branch) => `${branch.name_ar} - فرع ${branch.district_ar}`,
      ),
    )
    for (const [index, branch] of branches.entries()) {
      const { phone, openingHours, address_ar, mapsUrl, latitude, longitude } =
        store.branches[index]
      expect(branch.parentOrganization).toEqual({ '@id': organization['@id'] })
      expect(branch.telephone).toBe(phone)
      expect(branch.openingHours).toEqual(openingHours)
      expect(branch.address.streetAddress).toBe(address_ar)
      expect(branch.hasMap).toBe(mapsUrl)
      expect(branch.geo).toMatchObject({ latitude, longitude })
    }
    expect(json).not.toContain('NEEDS-AHMED')
  })
})

test('the browser tab title follows the language', async ({ page }) => {
  await openSite(page, 'en')
  await expect(page).toHaveTitle(texts.en.meta.title)

  await page.getByRole('button', { name: texts.en.switchLanguage }).click()
  await expect(page).toHaveTitle(texts.ar.meta.title)
})
