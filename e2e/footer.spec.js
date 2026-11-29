import { getMaxKm } from '../src/lib/delivery.js'
import { isPlaceholder } from '../src/lib/placeholder.js'
import { formatPrice } from '../src/lib/price.js'
import { categoryHash } from '../src/lib/routes.js'
import { fillIn } from '../src/lib/text.js'
import {
  branchLabel,
  categories,
  findLowContrastText,
  openSite,
  store,
  texts,
} from './helpers.js'
import { expect, test } from './test.js'

const t = texts.ar
const INFO_PAGES = ['delivery', 'returns', 'privacy', 'contact']

function footer(page) {
  return page.locator('footer')
}

test('the footer lists departments, branches and customer service, each leading to its page', async ({
  page,
}) => {
  await openSite(page, 'ar')
  const departments = footer(page).getByRole('navigation', {
    name: t.footer.departments,
  })
  await expect(departments.getByRole('link').first()).toHaveAttribute(
    'href',
    categoryHash(categories[0].id),
  )
  await departments
    .getByRole('button', { name: t.footer.allDepartments })
    .click()
  await expect(
    page.getByRole('dialog', { name: t.categories.title }),
  ).toBeVisible()
  await page.keyboard.press('Escape')

  const branches = footer(page).getByRole('navigation', {
    name: t.footer.branches,
  })
  for (const branch of store.branches) {
    await expect(
      branches.getByRole('link', { name: branchLabel(branch) }),
    ).toHaveAttribute('href', '#/branches')
    if (!isPlaceholder(branch.phone)) {
      await expect(branches.getByText(branch.phone)).toBeVisible()
    }
  }

  const service = footer(page).getByRole('navigation', {
    name: t.footer.service,
  })
  for (const id of INFO_PAGES) {
    await service.getByRole('link', { name: t.info[id].title }).click()
    await expect(page.locator('main h1')).toHaveText(t.info[id].title)
  }
  await expect(
    service.getByRole('button', { name: t.branchBar.help }),
  ).toBeVisible()
  await expect(
    service.getByRole('link', { name: t.footer.photoCredits }),
  ).toBeVisible()
})

test('payment on delivery, the commercial registration and the VAT number say "coming soon" until the family sends them', async ({
  page,
}) => {
  expect(isPlaceholder(store.commercialRegistration)).toBe(true)
  expect(isPlaceholder(store.vatNumber)).toBe(true)
  expect(isPlaceholder(store.paymentOnDelivery_ar)).toBe(true)
  for (const language of ['ar', 'en']) {
    const text = texts[language]
    await page.goto('about:blank')
    await openSite(page, language)
    for (const line of [
      fillIn(text.footer.payment, { value: text.comingSoon }),
      fillIn(text.footer.registration, { value: text.comingSoon }),
      fillIn(text.footer.vat, { value: text.comingSoon }),
      text.footer.social,
    ]) {
      await expect(footer(page).getByText(line, { exact: true })).toBeVisible()
    }
    await expect(footer(page)).not.toContainText('NEEDS-AHMED')
  }
})

test('the delivery page gives the fees, the minimum, free delivery and the hours from store.json, and says it is a draft', async ({
  page,
}) => {
  const { delivery } = store
  await openSite(page, 'ar', './#/delivery')
  const main = page.locator('main')
  await expect(main.getByText(t.info.draft)).toBeVisible()
  await expect(
    main.getByText(
      fillIn(t.info.delivery.zone, {
        km: delivery.zones[0].maxKm,
        fee: formatPrice(delivery.zones[0].fee, t.currency),
      }),
    ),
  ).toBeVisible()
  await expect(
    main.getByText(fillIn(t.info.delivery.beyond, { km: getMaxKm(delivery) })),
  ).toBeVisible()
  await expect(
    main.getByText(
      fillIn(t.info.delivery.minimum, {
        amount: formatPrice(delivery.minimumOrder, t.currency),
      }),
    ),
  ).toBeVisible()
  await expect(
    main.getByText(
      fillIn(t.info.delivery.free, {
        amount: formatPrice(delivery.freeFrom, t.currency),
      }),
    ),
  ).toBeVisible()
  for (const row of delivery.hours) {
    await expect(main.getByText(row.days_ar, { exact: false })).toBeVisible()
  }
  // Payment on delivery is still to come (NEEDS-AHMED).
  await expect(
    main
      .getByRole('heading', { name: t.info.delivery.paymentTitle })
      .locator('..'),
  ).toContainText(t.comingSoon)
})

test('the returns and privacy pages are short drafts; privacy explains the location', async ({
  page,
}) => {
  await openSite(page, 'ar', './#/returns')
  await expect(page.getByText(t.info.draft)).toBeVisible()
  for (const section of t.info.returns.sections) {
    await expect(
      page.getByRole('heading', { name: section.title }),
    ).toBeVisible()
  }
  await expect(
    page
      .getByRole('heading', { name: t.info.returns.periodTitle })
      .locator('..'),
  ).toContainText(t.comingSoon)

  await page.goto('./#/privacy')
  await expect(page.getByText(t.info.draft)).toBeVisible()
  await expect(page.getByRole('heading', { name: 'موقعك' })).toBeVisible()
  await expect(page.locator('main')).toContainText('لا نحفظ موقعك')

  // The contact page is not a policy, so it is not a draft.
  await page.goto('./#/contact')
  await expect(page.getByText(t.info.draft)).toHaveCount(0)
  for (const branch of store.branches) {
    await expect(
      page.getByRole('heading', { name: branchLabel(branch) }),
    ).toBeVisible()
  }
})

for (const theme of ['light', 'dark']) {
  test.describe(`${theme} mode`, () => {
    test.use({ colorScheme: theme })

    test('the footer and the policy pages pass AA contrast at 360px', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 360, height: 800 })
      for (const id of INFO_PAGES) {
        await openSite(page, 'ar', `./#/${id}`)
        await footer(page).scrollIntoViewIfNeeded()
        expect(await findLowContrastText(page), id).toEqual([])
      }
    })
  })
}
