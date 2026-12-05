import { productHash, searchHash } from '../src/lib/routes.js'
import { openSite, rawCategoryProducts, texts } from './helpers.js'
import { expect, test } from './test.js'

// The POS puts the carton count before the size ("بيبسي علب 24 * 320 مل" for one can at 2.50).
// The site drops it from single pieces (scripts/sources/stock-report/cartonCounts.js).
const pepsi = rawCategoryProducts('beverages').find(
  ({ id }) => id === '1040157',
)

test('a can sold from a carton shows without the carton count, on its page and in the search', async ({
  page,
}) => {
  const t = texts.ar
  expect(pepsi.name).toBe('بيبسي علب 320 /315 مل')
  await openSite(page, 'ar', `./${productHash(pepsi)}`)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(pepsi.name)
  await expect(page.locator('main')).not.toContainText('24 *')

  await openSite(page, 'ar', `./${searchHash('مياه صفاء مكة')}`)
  const main = page.locator('main')
  await expect(
    main.getByRole('heading', { name: 'مياه صفاء مكة 600 مل', exact: true }),
  ).toBeVisible()
  await expect(main).not.toContainText('28 * 600')
  await expect(
    page.getByRole('combobox', { name: t.search.label }),
  ).toBeVisible()
})
