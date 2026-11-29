import { getCallUrl, getMapEmbedUrl } from '../src/lib/branches.js'
import { isPlaceholder } from '../src/lib/placeholder.js'
import { fillIn } from '../src/lib/text.js'
import { branchLabel as fullLabel, openSite, store, texts } from './helpers.js'
import { expect, test } from './test.js'

const t = texts.ar

// The title of a branch card: "فرع الحرازات". The name on its sign is the line above it.
function branchLabel(branch) {
  return fillIn(t.contact.branch, { district: branch.district_ar })
}

// True once a photo has really loaded, not only its empty box.
function hasLoaded(photo) {
  return photo.evaluate((image) => image.complete && image.naturalWidth > 0)
}

test('the branches page shows the four branches with their hours, address, phone, buttons and map', async ({
  page,
}) => {
  await page.goto('./#/branches')
  const section = page.locator('main')
  await expect(section.getByRole('article')).toHaveCount(4)

  for (const branch of store.branches) {
    const label = branchLabel(branch)
    const card = section.getByRole('article', { name: label, exact: true })
    await expect(card.getByRole('heading', { name: label })).toBeVisible()
    await expect(card.getByText(branch.name_ar, { exact: true })).toBeVisible()
    await expect(card.getByText(t.comingSoon, { exact: true })).toHaveCount(0)

    await expect(card.locator('dt')).toHaveText(
      branch.hours.map((row) => row.days_ar),
    )
    await expect(card.locator('dd')).toHaveText(
      branch.hours.map((row) => row.time_ar),
    )
    await expect(card.getByText(branch.address_ar)).toBeVisible()
    await expect(card.getByText(branch.phone, { exact: true })).toBeVisible()

    await expect(
      card.getByRole('link', { name: t.contact.openInMaps }),
    ).toHaveAttribute('href', branch.mapsUrl)
    // The map is only added to the page once the visitor is close to it.
    await card.scrollIntoViewIfNeeded()
    await expect(
      card.getByTitle(fillIn(t.contact.mapTitle, { branch: label })),
    ).toHaveAttribute('src', getMapEmbedUrl(branch, 'ar'))

    await expect(
      card.getByRole('link', { name: `${t.contact.whatsapp} – ${label}` }),
    ).toHaveAttribute('href', `https://wa.me/${branch.whatsapp}`)
    await expect(
      card.getByRole('link', { name: `${t.contact.call} – ${label}` }),
    ).toHaveAttribute('href', getCallUrl(branch.phone))
  }
})

for (const language of ['ar', 'en']) {
  test(`a branch card shows its photo, or says the photo is coming soon (${language})`, async ({
    page,
  }) => {
    await openSite(page, language, './#/branches')
    const { contact } = texts[language]
    const cards = page.locator('main article')

    for (const [index, branch] of store.branches.entries()) {
      const card = cards.nth(index)
      await card.scrollIntoViewIfNeeded()
      const photo = card.getByRole('img', {
        name: fillIn(contact.photoAlt, {
          branch: fillIn(contact.branch, {
            district: branch[`district_${language}`],
          }),
        }),
      })
      const comingSoon = card.getByText(contact.photoComingSoon, {
        exact: true,
      })

      if (isPlaceholder(branch.photo)) {
        await expect(photo).toHaveCount(0)
        await expect(comingSoon).toBeVisible()
        await expect(comingSoon.locator('svg')).toHaveCount(1)
      } else {
        await expect.poll(() => hasLoaded(photo)).toBe(true)
        await expect(comingSoon).toHaveCount(0)
      }
    }
    // Only Al Mahamid has the owner's own photos so far.
    expect(
      store.branches
        .filter((branch) => !isPlaceholder(branch.photo))
        .map((branch) => branch.id),
    ).toEqual(['al-mahamid'])
  })
}

test('Al Harazat is back as Bayariq Al Tawfiq: pickup only, open 24 hours, with WhatsApp, a call button, the map and a photo to come', async ({
  page,
}) => {
  const harazat = store.branches.find((branch) => branch.id === 'al-harazat')
  expect(harazat).toMatchObject({ whatsapp: '966536642990', delivers: false })

  await page.goto('./#/branches')
  const card = page
    .locator('main')
    .getByRole('article', { name: branchLabel(harazat), exact: true })
  await expect(
    card.getByText('أسواق بيارق التوفيق التجارية', { exact: true }),
  ).toBeVisible()
  await expect(card.getByText(texts.ar.pickupOnly.card)).toBeVisible()
  await expect(card.locator('dd')).toHaveText(['24 ساعة'])
  await expect(card.getByText(t.contact.photoComingSoon)).toBeVisible()
  await expect(
    card.getByRole('link', {
      name: `${t.contact.whatsapp} – ${branchLabel(harazat)}`,
    }),
  ).toHaveAttribute('href', 'https://wa.me/966536642990')
  await expect(
    card.getByRole('link', {
      name: `${t.contact.call} – ${branchLabel(harazat)}`,
    }),
  ).toHaveAttribute('href', 'tel:+966536642990')
  await card.scrollIntoViewIfNeeded()
  await expect(
    card.getByTitle(
      fillIn(t.contact.mapTitle, { branch: branchLabel(harazat) }),
    ),
  ).toHaveAttribute('src', getMapEmbedUrl(harazat, 'ar'))

  // The other pages name it with the store name on its sign.
  expect(fullLabel(harazat)).toBe('أسواق بيارق التوفيق التجارية - فرع الحرازات')
  await page.goto('./#/contact')
  await expect(
    page.getByRole('heading', { name: fullLabel(harazat) }),
  ).toBeVisible()
})
