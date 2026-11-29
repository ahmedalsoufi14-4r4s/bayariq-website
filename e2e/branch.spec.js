import { getDeliveryAlternative } from '../src/lib/branchChoice.js'
import { fillIn } from '../src/lib/text.js'
import { branchLabel, chooseBranch, openSite, store, texts } from './helpers.js'
import { expect, test } from './test.js'

const t = texts.ar
const [mahamid, kilo14, hamdaniyah, harazat] = store.branches
// The family's words when delivery is asked for from Al Harazat.
const PICKUP_ONLY_MESSAGE =
  'التوصيل غير متاح من هذا الفرع حاليًا، وسيتوفر قريبًا. يمكنك الاستلام من الفرع أو اختيار فرع آخر للتوصيل.'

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

    // Every branch, for delivery too: Al Harazat says it is pickup only.
    await expect(dialog.locator('input[name="branch"]')).toHaveCount(4)
    await expect(
      dialog
        .locator('label')
        .filter({ hasText: branchLabel(harazat) })
        .getByText(t.pickupOnly.badge),
    ).toBeVisible()
    await expect(dialog.getByText(t.pickupOnly.badge)).toHaveCount(1)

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

test('delivery from Al Harazat shows the store message, with one tap to pickup or to the nearest branch that delivers', async ({
  page,
}) => {
  expect(harazat.id).toBe('al-harazat')
  const alternative = getDeliveryAlternative({
    branch: harazat,
    place: null,
    branches: store.branches,
    delivery: store.delivery,
  })
  expect(alternative).toBe(mahamid)

  await page.goto('./')
  await branchBarButton(page).click()
  const dialog = chooser(page)
  const confirm = dialog.getByRole('button', { name: t.chooser.confirm })
  const harazatRadio = dialog.getByRole('radio', {
    name: new RegExp(branchLabel(harazat)),
  })
  await dialog.getByRole('radio', { name: t.chooser.delivery }).check()
  await harazatRadio.check()
  await expect(dialog.getByText(PICKUP_ONLY_MESSAGE)).toBeVisible()
  await expect(confirm).toBeDisabled()
  await expect(dialog.getByText(t.chooser.pickupOnlyHint)).toBeVisible()

  // One tap: delivery from the nearest branch that delivers.
  await dialog
    .getByRole('button', {
      name: fillIn(t.pickupOnly.deliverFrom, { branch: branchLabel(mahamid) }),
    })
    .click()
  await expect(
    dialog.getByRole('radio', { name: new RegExp(branchLabel(mahamid)) }),
  ).toBeChecked()
  await expect(dialog.getByText(PICKUP_ONLY_MESSAGE)).toHaveCount(0)
  await expect(confirm).toBeEnabled()

  // One tap: pickup from Al Harazat.
  await harazatRadio.check()
  await dialog.getByRole('button', { name: t.pickupOnly.pickup }).click()
  await expect(
    dialog.getByRole('radio', { name: t.chooser.pickup }),
  ).toBeChecked()
  await expect(harazatRadio).toBeChecked()
  await confirm.click()
  await expect(branchBarButton(page)).toContainText(
    fillIn(t.branchBar.pickup, {
      branch: fillIn(t.contact.branch, { district: harazat.district_ar }),
    }),
  )
})

test.describe('with pickup from Al Harazat chosen', () => {
  test.beforeEach(async ({ page }) => {
    await chooseBranch(page, 'pickup', 'al-harazat')
  })

  test('asking for delivery in the cart shows the message, and pickup or the nearest delivering branch is one tap away', async ({
    page,
  }) => {
    await page.goto('./#/cart')
    const form = page.getByRole('form', { name: t.order.title })
    await expect(form).toContainText(branchLabel(harazat))
    const delivery = form.getByRole('radio', {
      name: t.order.message.delivery,
    })
    const pickup = form.getByRole('radio', { name: t.order.message.pickup })
    await expect(pickup).toBeChecked()

    await delivery.check()
    await expect(form.getByText(PICKUP_ONLY_MESSAGE)).toBeVisible()
    await form.getByRole('button', { name: t.pickupOnly.pickup }).click()
    await expect(pickup).toBeChecked()
    await expect(form.getByText(PICKUP_ONLY_MESSAGE)).toHaveCount(0)

    await delivery.check()
    await form
      .getByRole('button', {
        name: fillIn(t.pickupOnly.deliverFrom, {
          branch: branchLabel(mahamid),
        }),
      })
      .click()
    await expect(delivery).toBeChecked()
    await expect(form).toContainText(branchLabel(mahamid))
    await expect(form.getByText(PICKUP_ONLY_MESSAGE)).toHaveCount(0)
    await expect(branchBarButton(page)).toContainText(
      fillIn(t.branchBar.delivery, { branch: branchLabel(mahamid) }),
    )
  })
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
