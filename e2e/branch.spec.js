import { fillIn } from '../src/lib/text.js'
import {
  branchLabel,
  hiddenBranches,
  openSite,
  store,
  texts,
} from './helpers.js'
import { expect, test } from './test.js'

const t = texts.ar
const [mahamid, kilo14, hamdaniyah] = store.branches

function chooser(page) {
  return page.getByRole('dialog', { name: t.chooser.title })
}

// The button in the white bar under the header.
function branchBarButton(page) {
  return page.locator('header + div').getByRole('button').first()
}

test.describe('on a first visit', () => {
  // Every other test starts with a branch chosen (playwright.config.js).
  test.use({ storageState: { cookies: [], origins: [] } })

  test('a dialog asks for delivery or pickup and the branch, and the choice is remembered', async ({
    page,
  }) => {
    await page.goto('./')
    const dialog = chooser(page)
    await expect(dialog).toBeVisible()
    const confirm = dialog.getByRole('button', { name: t.chooser.confirm })
    await expect(confirm).toBeDisabled()
    await expect(dialog.getByText(t.chooser.chooseHint)).toBeVisible()

    // Every active branch, and never the hidden one.
    await expect(dialog.locator('input[name="branch"]')).toHaveCount(
      store.branches.length,
    )
    for (const hidden of hiddenBranches) {
      await expect(dialog.getByText(hidden.district_ar)).toHaveCount(0)
    }

    await dialog.getByRole('radio', { name: t.chooser.pickup }).check()
    await dialog
      .getByRole('radio', { name: new RegExp(branchLabel(kilo14)) })
      .check()
    await confirm.click()
    await expect(dialog).toBeHidden()
    const shown = fillIn(t.branchBar.pickup, { branch: branchLabel(kilo14) })
    await expect(branchBarButton(page)).toContainText(shown)

    await page.reload()
    await expect(branchBarButton(page)).toContainText(shown)
    await expect(chooser(page)).toHaveCount(0)
  })

  test('closing the dialog saves nothing: the bar asks for a choice and opens it again', async ({
    page,
  }) => {
    await page.goto('./')
    await expect(chooser(page)).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(chooser(page)).toBeHidden()
    await expect(branchBarButton(page)).toContainText(t.branchBar.choose)
    await branchBarButton(page).click()
    await expect(chooser(page)).toBeVisible()
  })
})

test.describe('with a location next to the Al Hamdaniyah branch', () => {
  test.use({
    storageState: { cookies: [], origins: [] },
    geolocation: {
      latitude: hamdaniyah.latitude + 0.01,
      longitude: hamdaniyah.longitude,
    },
    permissions: ['geolocation'],
  })

  test('"use my location" picks the nearest branch that delivers, shows the distances, and saves nothing', async ({
    page,
  }) => {
    await page.goto('./')
    const dialog = chooser(page)
    await dialog.getByRole('radio', { name: t.chooser.delivery }).check()
    await dialog.getByRole('button', { name: t.chooser.useLocation }).click()

    await expect(
      dialog.getByText(
        fillIn(t.chooser.suggestedDelivery, {
          branch: branchLabel(hamdaniyah),
        }),
      ),
    ).toBeVisible()
    const nearest = dialog.getByRole('radio', {
      name: new RegExp(branchLabel(hamdaniyah)),
    })
    await expect(nearest).toBeChecked()
    await expect(
      dialog.getByText(t.chooser.nearest, { exact: true }),
    ).toBeVisible()
    await expect(dialog.getByText(/كم$/)).toHaveCount(store.branches.length)
    await expect(dialog.getByText(t.chooser.privacy)).toBeVisible()

    await dialog.getByRole('button', { name: t.chooser.confirm }).click()
    const saved = await page.evaluate(() => JSON.stringify({ ...localStorage }))
    expect(saved).not.toContain(String(hamdaniyah.latitude + 0.01).slice(0, 7))
    await expect(branchBarButton(page)).toContainText(
      fillIn(t.branchBar.delivery, { branch: branchLabel(hamdaniyah) }),
    )
  })
})

test('the bar shows the saved choice, and a new choice reaches the cart', async ({
  page,
}) => {
  await openSite(page, 'ar')
  await expect(branchBarButton(page)).toContainText(
    fillIn(t.branchBar.delivery, { branch: branchLabel(mahamid) }),
  )
  await expect(branchBarButton(page)).toContainText(t.branchBar.change)

  await branchBarButton(page).click()
  const dialog = chooser(page)
  // The dialog starts from the saved choice.
  await expect(
    dialog.getByRole('radio', { name: t.chooser.delivery }),
  ).toBeChecked()
  await expect(
    dialog.getByRole('radio', { name: new RegExp(branchLabel(mahamid)) }),
  ).toBeChecked()
  await dialog.getByRole('radio', { name: t.chooser.pickup }).check()
  await dialog
    .getByRole('radio', { name: new RegExp(branchLabel(hamdaniyah)) })
    .check()
  await dialog.getByRole('button', { name: t.chooser.confirm }).click()

  await page.goto('./#/cart')
  const form = page.getByRole('form', { name: t.order.title })
  await expect(
    form.getByRole('radio', { name: t.order.message.pickup }),
  ).toBeChecked()
  await expect(form).toContainText(branchLabel(hamdaniyah))
})

test('a saved choice of a branch that no longer exists is asked again', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'bayariq-branch-choice',
      JSON.stringify({ method: 'pickup', branchId: 'closed-branch' }),
    ),
  )
  await page.goto('./')
  await expect(chooser(page)).toBeVisible()
})
