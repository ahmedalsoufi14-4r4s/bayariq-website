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

test('the footer and every info page give the company, its commercial registration and VAT number', async ({
  page,
}) => {
  expect(store).toMatchObject({
    company_ar: 'شركة بيارق التوفيق التجارية',
    commercialRegistration: '7008534708',
    vatNumber: '311062246800003',
  })
  for (const language of ['ar', 'en']) {
    const text = texts[language]
    await page.goto('about:blank')
    await openSite(page, language)
    for (const line of [
      store[`company_${language}`],
      `${text.footer.registration}: 7008534708`,
      `${text.footer.vat}: 311062246800003`,
      fillIn(text.footer.payment, {
        value: language === 'ar' ? 'كاش أو شبكة' : 'Cash or Card',
      }),
      text.footer.social,
    ]) {
      await expect(footer(page).getByText(line, { exact: true })).toBeVisible()
    }
    await expect(footer(page)).not.toContainText('NEEDS-AHMED')
  }

  // Back to Arabic for the info pages.
  await page.goto('about:blank')
  await openSite(page, 'ar')
  for (const address of [
    './#/delivery',
    './#/returns',
    './#/privacy',
    './#/contact',
  ]) {
    await page.goto(address)
    const legal = page
      .locator('main')
      .getByRole('heading', { name: t.info.legalTitle })
      .locator('..')
    await expect(legal).toContainText('شركة بيارق التوفيق التجارية')
    await expect(legal).toContainText('7008534708')
    await expect(legal).toContainText('311062246800003')
  }
})

test('the family approved every info page; only the privacy page’s new parts about saved orders say they are drafts', async ({
  page,
}) => {
  for (const [language, word] of [
    ['ar', 'مسودة'],
    ['en', 'Draft'],
  ]) {
    await page.goto('about:blank')
    await openSite(page, language)
    for (const address of ['./#/delivery', './#/returns', './#/contact']) {
      await page.goto(address)
      await page.locator('main h1').waitFor()
      await expect(page.locator('main'), address).not.toContainText(word)
    }
    // NEEDS-AHMED: waiting for the family's approval (NEEDS_FROM_AHMED.md).
    await page.goto('./#/privacy')
    const privacy = texts[language].info.privacy
    const drafts = privacy.sections.filter((section) => section.draft)
    expect(drafts.map((section) => section.title)).toHaveLength(2)
    await expect(
      page.locator('main').getByText(texts[language].info.draftSection),
    ).toHaveCount(drafts.length)
    for (const section of drafts) {
      await expect(
        page.getByRole('heading', { name: section.title }).locator('..'),
      ).toContainText(texts[language].info.draftSection)
    }
  }
})

test('the delivery page gives the fees, the minimum, free delivery and the hours from store.json', async ({
  page,
}) => {
  const { delivery } = store
  await openSite(page, 'ar', './#/delivery')
  const main = page.locator('main')
  await expect(
    main.getByText(
      fillIn(t.info.delivery.zone, {
        km: delivery.zones[0].maxKm,
        fee: formatPrice(delivery.zones[0].fee, t.currency),
        time: delivery.zones[0].time_ar,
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
  // The zones with their times, as the family gave them.
  await expect(main).toContainText(
    'حتى 3 كم من الفرع: 5 ر.س، ويصل طلبك خلال 5 إلى 10 دقائق تقريبًا',
  )
  await expect(main).toContainText(
    'من 3 إلى 5 كم: 10 ر.س، ويصل طلبك خلال 15 دقيقة تقريبًا',
  )
  await expect(main).toContainText('أقل طلب للتوصيل: 20 ر.س')
  // Al Harazat is pickup only, and cash or card is paid at the door, with change if needed.
  await expect(main).toContainText(
    'أسواق بيارق التوفيق التجارية - فرع الحرازات: للاستلام فقط حاليًا، والتوصيل منه قريبًا.',
  )
  await expect(
    main
      .getByRole('heading', { name: t.info.delivery.paymentTitle })
      .locator('..'),
  ).toContainText('تدفع عند استلام طلبك: كاش أو شبكة.')
  await expect(main).toContainText('50 أو 100 أو 200 أو 500 ريال')
})

test('the returns page gives the approved rules: 3 days at most from the purchase, only with the invoice', async ({
  page,
}) => {
  for (const [language, rules] of [
    [
      'ar',
      [
        'خلال 3 أيام كحد أقصى من تاريخ الشراء.',
        'بوجود الفاتورة فقط، فاحتفظ بها.',
      ],
    ],
    [
      'en',
      [
        'Within 3 days at most from the purchase date.',
        'Only with the invoice, so please keep it.',
      ],
    ],
  ]) {
    await page.goto('about:blank')
    await openSite(page, language, './#/returns')
    const text = texts[language]
    const section = page
      .getByRole('heading', { name: text.info.returns.rulesTitle })
      .locator('..')
    await expect(section.getByRole('listitem')).toHaveText(rules)
  }
})

test('the privacy page explains the location; the contact page lists every branch', async ({
  page,
}) => {
  await openSite(page, 'ar', './#/privacy')
  await expect(page.getByRole('heading', { name: 'موقعك' })).toBeVisible()
  await expect(page.locator('main')).toContainText('لا نحفظ موقعك')
  // Saved orders: what, why, who sees them, and the 12 months.
  const order = page.getByRole('heading', { name: 'طلبك' }).locator('..')
  for (const words of ['رقم جوالك', 'إلا العاملون', 'بعد 12 شهرًا']) {
    await expect(order).toContainText(words)
  }

  await page.goto('./#/contact')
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
