// The panel's Team screen (Stage F), against the in-memory backend (src/lib/backend/adminMock.js,
// which follows the rules of the database functions and the Edge Functions): owners only, invite
// a branch manager or an owner, the invite link, change a name, an email or a manager's branch,
// turn a login off and on, delete one that is off, and two managers on one branch.
import { MOCK_ACCOUNTS } from '../src/lib/backend/mockAccounts.js'
import { fillIn } from '../src/lib/text.js'
import {
  admin,
  openPanel,
  openScreen,
  signIn,
  smallTargets,
} from './panelHelpers.js'
import { expect, test } from './test.js'

const a = admin.ar
const u = a.users
const [owner, manager] = MOCK_ACCOUNTS
const NEW_MANAGER = { name: 'سعيد', email: 'saeed@example.com' }

function screen(page) {
  return page.locator('main:visible')
}
function card(page, text) {
  return screen(page).getByRole('listitem').filter({ hasText: text })
}
const message = (page, text) => screen(page).getByText(text)

async function openUsers(page, language = 'ar') {
  const errors = await openPanel(page, language)
  await signIn(page, owner, language)
  await openScreen(page, 'users', language)
  return errors
}

async function invite(page, { name, email }, branch = 'الحمدانية') {
  await screen(page).getByRole('button', { name: u.invite }).click()
  await screen(page)
    .getByRole('textbox', { name: u.name, exact: true })
    .fill(name)
  await screen(page)
    .getByRole('textbox', { name: u.email, exact: true })
    .fill(email)
  await screen(page).getByRole('radio', { name: branch }).check()
  await screen(page).getByRole('button', { name: u.send, exact: true }).click()
}

// Signs in with an account in a second browser (the mock keeps its people in localStorage, so it
// gets them from this one) and gives the sentence the login screen shows.
async function signInElsewhere(page, browser, account) {
  const people = await page.evaluate(() =>
    localStorage.getItem('bayariq-mock-staff'),
  )
  const other = await browser.newContext({ baseURL: page.url() })
  await other.addInitScript(
    (value) => localStorage.setItem('bayariq-mock-staff', value),
    people,
  )
  const otherPage = await other.newPage()
  await openPanel(otherPage)
  await otherPage.getByLabel(a.login.email).fill(account.email)
  await otherPage
    .getByLabel(a.login.password, { exact: true })
    .fill(account.password)
  await otherPage
    .getByRole('button', { name: a.login.submit, exact: true })
    .click()
  // Signed in (the orders screen) or refused (a sentence that says why). Empty message areas
  // (the payments card has one) do not count.
  const alert = otherPage.getByRole('alert').filter({ hasText: /\S/ })
  const orders = otherPage.getByRole('heading', { name: a.orders.title })
  await expect(alert.or(orders).first()).toBeVisible()
  const sentence = (await alert.count()) ? await alert.textContent() : null
  await other.close()
  return sentence
}

const action = (person, name, text) =>
  person.getByRole('button', {
    name: fillIn(u.actionLabel, { action: text, name }),
  })

const noSideways = async (page) =>
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0)

test('only an owner has the Team screen', async ({ page }) => {
  const errors = await openPanel(page)
  await signIn(page, manager)
  await expect(
    page
      .getByRole('navigation', { name: a.nav.label })
      .getByRole('button', { name: a.nav.users }),
  ).toHaveCount(0)
  expect(errors).toEqual([])
})

test('an owner sees who can sign in: themselves (not to be turned off) and the manager', async ({
  page,
}) => {
  const errors = await openUsers(page)
  await expect(
    screen(page).getByRole('heading', { name: fillIn(u.owners, { count: 1 }) }),
  ).toBeVisible()
  const me = card(page, owner.email)
  await expect(me).toContainText(u.me)
  await expect(me).toContainText(u.owner)
  // Their own name and email, but never turning themselves off or deleting themselves.
  await expect(
    me.getByRole('button', {
      name: fillIn(u.actionLabel, {
        action: u.editName,
        name: owner.staff.displayName,
      }),
    }),
  ).toBeVisible()
  for (const action of [u.turnOff, u.delete]) {
    await expect(
      me.getByRole('button', { name: new RegExp(action) }),
    ).toHaveCount(0)
  }
  const theManager = card(page, manager.email)
  await expect(theManager).toContainText(
    fillIn(u.managerOf, { branch: 'المحاميد' }),
  )
  await expect(theManager).toContainText(u.status.active)
  expect(errors).toEqual([])
})

test('inviting a manager: the form checks first, then the invite is sent and listed as waiting', async ({
  page,
}) => {
  const errors = await openUsers(page)
  // Missing name, then a wrong email: said before anything is sent.
  await screen(page).getByRole('button', { name: u.invite }).click()
  await screen(page).getByRole('button', { name: u.send, exact: true }).click()
  await expect(page.getByRole('alert')).toContainText(a.errors.invalid_name)
  await screen(page)
    .getByRole('textbox', { name: u.name, exact: true })
    .fill(NEW_MANAGER.name)
  await screen(page)
    .getByRole('textbox', { name: u.email, exact: true })
    .fill('saeed')
  await screen(page).getByRole('button', { name: u.send, exact: true }).click()
  await expect(page.getByRole('alert')).toContainText(a.errors.invalid_email)
  await screen(page).getByRole('button', { name: u.cancel }).click()

  await invite(page, NEW_MANAGER)
  await expect(message(page, fillIn(u.done.invited, NEW_MANAGER))).toBeVisible()
  const invited = card(page, NEW_MANAGER.email)
  await expect(invited).toContainText(u.status.invited)
  await expect(invited).toContainText(
    fillIn(u.managerOf, { branch: 'الحمدانية' }),
  )
  // Asked again while waiting: the email goes again, no second line.
  await invited
    .getByRole('button', {
      name: fillIn(u.actionLabel, { action: u.resend, name: NEW_MANAGER.name }),
    })
    .click()
  await expect(message(page, fillIn(u.done.resent, NEW_MANAGER))).toBeVisible()
  await expect(card(page, NEW_MANAGER.email)).toHaveCount(1)
  // An email that already has a login with a password is refused.
  await invite(page, { name: 'آخر', email: manager.email })
  await expect(page.getByRole('alert')).toContainText(a.errors.email_taken)
  expect(errors).toEqual([])
})

test('the invite link: the new manager chooses a password, sees only their branch, and is then shown as on', async ({
  page,
  context,
}) => {
  await openUsers(page)
  await invite(page, NEW_MANAGER, 'كيلو 14')
  await expect(card(page, NEW_MANAGER.email)).toContainText(u.status.invited)

  // The same browser (the mock's people are in localStorage), another tab: the email's link.
  const tab = await context.newPage()
  const errors = []
  tab.on('pageerror', (error) => errors.push(error.message))
  await tab.goto(`./admin.html#type=invite&email=${NEW_MANAGER.email}`)
  await expect(
    tab.getByRole('heading', { name: a.login.inviteTitle }),
  ).toBeVisible()
  await expect(tab.getByText(a.login.inviteHelp)).toBeVisible()
  await tab.getByLabel(a.login.newPassword).fill('a-good-password')
  await tab.getByRole('button', { name: a.login.newPasswordSubmit }).click()
  await expect(tab.getByRole('heading', { name: a.orders.title })).toBeVisible()
  // A manager: no Users screen. The used link is gone from the address.
  await expect(
    tab
      .getByRole('navigation', { name: a.nav.label })
      .getByRole('button', { name: a.nav.users }),
  ).toHaveCount(0)
  expect(new URL(tab.url()).hash).toBe('')

  // The owner's tab (still signed in) shows the change after a reload.
  await page.reload()
  await openScreen(page, 'users')
  await expect(card(page, NEW_MANAGER.email)).toContainText(u.status.active)
  expect(errors).toEqual([])
})

test('moving a manager to another branch, with an Undo', async ({ page }) => {
  const errors = await openUsers(page)
  const theManager = card(page, manager.email)
  await theManager
    .getByRole('button', {
      name: fillIn(u.actionLabel, {
        action: u.changeBranch,
        name: manager.staff.displayName,
      }),
    })
    .click()
  await theManager.getByRole('radio', { name: 'كيلو 14' }).check()
  await theManager.getByRole('button', { name: u.saveBranch }).click()
  await expect(
    message(
      page,
      fillIn(u.done.moved, {
        name: manager.staff.displayName,
        branch: 'كيلو 14',
      }),
    ),
  ).toBeVisible()
  await expect(theManager).toContainText(
    fillIn(u.managerOf, { branch: 'كيلو 14' }),
  )
  await screen(page).getByRole('button', { name: u.undo }).click()
  await expect(theManager).toContainText(
    fillIn(u.managerOf, { branch: 'المحاميد' }),
  )
  expect(errors).toEqual([])
})

test('turning a manager off asks first, stops their sign-in, and can be undone', async ({
  page,
  browser,
}) => {
  const errors = await openUsers(page)
  const theManager = card(page, manager.email)
  const name = manager.staff.displayName
  await theManager
    .getByRole('button', {
      name: fillIn(u.actionLabel, { action: u.turnOff, name }),
    })
    .click()
  // The question; "no" changes nothing.
  await expect(theManager.getByRole('alertdialog')).toContainText(
    fillIn(u.confirmOff, { name }),
  )
  await theManager.getByRole('button', { name: u.confirmOffNo }).click()
  await expect(theManager).toContainText(u.status.active)

  await theManager
    .getByRole('button', {
      name: fillIn(u.actionLabel, { action: u.turnOff, name }),
    })
    .click()
  await theManager.getByRole('button', { name: u.confirmOffYes }).click()
  await expect(message(page, fillIn(u.done.off, { name }))).toBeVisible()
  await expect(theManager).toContainText(u.status.off)

  // Their sign-in is refused, with a sentence that says why.
  expect(await signInElsewhere(page, browser, manager)).toContain(
    a.errors.account_off,
  )

  // Undo turns them on again.
  await screen(page).getByRole('button', { name: u.undo }).click()
  await expect(message(page, fillIn(u.done.on, { name }))).toBeVisible()
  await expect(theManager).toContainText(u.status.active)
  expect(errors).toEqual([])
})

test('on a phone: the Team screen, the invite form, an owner’s invite and a delete fit at 360 px with big targets (screenshots)', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 })
  const errors = await openUsers(page)
  // Six tabs in the bottom bar for an owner, each name on one line.
  const tabs = page
    .getByRole('navigation', { name: a.nav.label })
    .getByRole('button')
  await expect(tabs).toHaveCount(6)
  for (const height of await tabs.evaluateAll((items) =>
    items.map((item) => item.getBoundingClientRect().height),
  )) {
    expect(height).toBeLessThanOrEqual(64)
  }
  await invite(page, NEW_MANAGER)
  await expect(card(page, NEW_MANAGER.email)).toBeVisible()
  await noSideways(page)
  expect(await smallTargets(page)).toEqual([])
  await page.screenshot({
    path: 'screenshots/panel-users-ar-360.png',
    fullPage: true,
  })

  await screen(page).getByRole('button', { name: u.invite }).click()
  await noSideways(page)
  expect(await smallTargets(page)).toEqual([])
  await page.screenshot({ path: 'screenshots/panel-users-invite-ar-360.png' })
  // An owner: no branch, and a question before the invite goes.
  await screen(page).getByRole('radio', { name: u.roleOwner }).check()
  await screen(page)
    .getByRole('textbox', { name: u.name, exact: true })
    .fill('نورة')
  await screen(page)
    .getByRole('textbox', { name: u.email, exact: true })
    .fill('noura@example.com')
  await screen(page).getByRole('button', { name: u.send, exact: true }).click()
  await expect(screen(page).getByRole('alertdialog')).toBeVisible()
  await noSideways(page)
  await page.screenshot({
    path: 'screenshots/panel-users-owner-ar-360.png',
    fullPage: true,
  })
  await screen(page).getByRole('button', { name: u.confirmOffNo }).click()
  await screen(page).getByRole('button', { name: u.cancel }).click()

  const name = manager.staff.displayName
  const theManager = card(page, manager.email)
  await action(theManager, name, u.turnOff).click()
  await noSideways(page)
  await page.screenshot({ path: 'screenshots/panel-users-confirm-ar-360.png' })
  await theManager.getByRole('button', { name: u.confirmOffYes }).click()
  await action(theManager, name, u.delete).click()
  await expect(theManager.getByRole('alertdialog')).toBeVisible()
  await noSideways(page)
  expect(await smallTargets(page)).toEqual([])
  await page.screenshot({ path: 'screenshots/panel-users-delete-ar-360.png' })
  await theManager.getByRole('button', { name: u.confirmDeleteYes }).click()
  await screen(page)
    .getByText(fillIn(u.deletedTitle, { count: 1 }))
    .click()
  await noSideways(page)
  expect(await smallTargets(page)).toEqual([])
  await page.screenshot({
    path: 'screenshots/panel-users-deleted-ar-360.png',
    fullPage: true,
  })
  expect(errors).toEqual([])
})

test('the Team screen in English at 1280 px', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 })
  const errors = await openUsers(page, 'en')
  await expect(
    screen(page).getByRole('heading', {
      name: fillIn(admin.en.users.managers, { count: 1 }),
    }),
  ).toBeVisible()
  await page.screenshot({ path: 'screenshots/admin-users-en-1280.png' })
  expect(errors).toEqual([])
})

test('an owner changes a member’s name, with an Undo', async ({ page }) => {
  const errors = await openUsers(page)
  const name = manager.staff.displayName
  const theManager = card(page, manager.email)
  await action(theManager, name, u.editName).click()
  const box = theManager.getByLabel(fillIn(u.nameLabel, { name }))
  await box.fill('   ')
  await theManager.getByRole('button', { name: u.saveName }).click()
  await expect(page.getByRole('alert')).toContainText(a.errors.invalid_name)
  await box.fill('  سالم  ')
  await theManager.getByRole('button', { name: u.saveName }).click()
  await expect(
    message(page, fillIn(u.done.named, { name: 'سالم' })),
  ).toBeVisible()
  await expect(theManager.getByText('سالم', { exact: true })).toBeVisible()
  await screen(page).getByRole('button', { name: u.undo }).click()
  await expect(theManager.getByText(name, { exact: true })).toBeVisible()
  expect(errors).toEqual([])
})

test('changing an email: typed twice, a question, then the account moves at once and the old email stops working', async ({
  page,
  browser,
}) => {
  const errors = await openUsers(page)
  const name = manager.staff.displayName
  const theManager = card(page, manager.email)
  await action(theManager, name, u.changeEmail).click()
  const first = theManager.getByLabel(fillIn(u.newEmailLabel, { name }))
  const second = theManager.getByLabel(u.newEmailAgain)
  const save = theManager.getByRole('button', { name: u.saveEmail })
  await expect(theManager.getByText(u.newEmailHint)).toBeVisible()

  // Two different emails: said at once, no question.
  await first.fill('a@example.com')
  await second.fill('b@example.com')
  await save.click()
  await expect(page.getByRole('alert')).toContainText(a.errors.emails_differ)
  await expect(theManager.getByRole('alertdialog')).toHaveCount(0)

  // The same address: refused after the question.
  await first.fill(manager.email)
  await second.fill(manager.email)
  await save.click()
  await theManager.getByRole('button', { name: u.confirmEmailYes }).click()
  await expect(page.getByRole('alert')).toContainText(a.errors.same_email)

  // The question, in the words agreed; "no" changes nothing.
  await first.fill(' Mahamid.Boss@Example.com ')
  await second.fill('mahamid.boss@example.com')
  await save.click()
  await expect(theManager.getByRole('alertdialog')).toContainText(
    fillIn(u.confirmEmail, { name }),
  )
  await theManager.getByRole('button', { name: u.confirmOffNo }).click()
  await expect(theManager).toContainText(manager.email)
  await save.click()
  await theManager.getByRole('button', { name: u.confirmEmailYes }).click()
  await expect(
    message(
      page,
      fillIn(u.done.emailChanged, { email: 'mahamid.boss@example.com', name }),
    ),
  ).toBeVisible()
  const moved = card(page, 'mahamid.boss@example.com')
  await expect(moved).toContainText(name)
  await expect(card(page, manager.email)).toHaveCount(0)

  // The old email no longer signs in; the new one does, with the same password.
  expect(await signInElsewhere(page, browser, manager)).toContain(
    a.errors.invalid_login,
  )
  expect(
    await signInElsewhere(page, browser, {
      ...manager,
      email: 'mahamid.boss@example.com',
    }),
  ).toBe(null)
  expect(errors).toEqual([])
})

test('only an account that is off can be deleted; it asks first, keeps the name in a folded list, and the login is closed', async ({
  page,
  browser,
}) => {
  const errors = await openUsers(page)
  const name = manager.staff.displayName
  const theManager = card(page, manager.email)
  await expect(action(theManager, name, u.delete)).toHaveCount(0)
  await action(theManager, name, u.turnOff).click()
  await theManager.getByRole('button', { name: u.confirmOffYes }).click()
  await expect(theManager).toContainText(u.status.off)

  await action(theManager, name, u.delete).click()
  await expect(theManager.getByRole('alertdialog')).toContainText(
    fillIn(u.confirmDelete, { name }),
  )
  await theManager.getByRole('button', { name: u.confirmOffNo }).click()
  await expect(theManager).toBeVisible()
  await action(theManager, name, u.delete).click()
  await theManager.getByRole('button', { name: u.confirmDeleteYes }).click()
  await expect(message(page, fillIn(u.done.deleted, { name }))).toBeVisible()
  await expect(card(page, manager.email)).toHaveCount(0)
  await expect(screen(page).getByText(u.emptyTitle)).toBeVisible()

  // Folded at the bottom, read only.
  const deleted = screen(page).getByText(fillIn(u.deletedTitle, { count: 1 }))
  await expect(screen(page).getByText(u.deletedNote)).toBeHidden()
  await deleted.click()
  await expect(screen(page).getByText(u.deletedNote)).toBeVisible()
  const row = screen(page).getByRole('listitem').filter({ hasText: name })
  await expect(row).toContainText(fillIn(u.managerOf, { branch: 'المحاميد' }))
  await expect(row.getByRole('button')).toHaveCount(0)

  // The login is closed for good.
  expect(await signInElsewhere(page, browser, manager)).toContain(
    a.errors.invalid_login,
  )
  expect(errors).toEqual([])
})

test('an owner invites another owner, after a clear question; an owner has no branch', async ({
  page,
}) => {
  const errors = await openUsers(page)
  await screen(page).getByRole('button', { name: u.invite }).click()
  await screen(page).getByRole('radio', { name: u.roleOwner }).check()
  await expect(
    screen(page).getByRole('radio', { name: 'الحمدانية' }),
  ).toHaveCount(0)
  await screen(page)
    .getByRole('textbox', { name: u.name, exact: true })
    .fill('نورة')
  await screen(page)
    .getByRole('textbox', { name: u.email, exact: true })
    .fill('noura@example.com')
  await screen(page).getByRole('button', { name: u.send, exact: true }).click()
  const question = screen(page).getByRole('alertdialog')
  await expect(question).toContainText(fillIn(u.confirmOwner, { name: 'نورة' }))
  // No sends nothing.
  await question.getByRole('button', { name: u.confirmOffNo }).click()
  await expect(card(page, 'noura@example.com')).toHaveCount(0)
  await screen(page).getByRole('button', { name: u.send, exact: true }).click()
  await screen(page).getByRole('button', { name: u.confirmOwnerYes }).click()
  await expect(
    message(
      page,
      fillIn(u.done.invited, { name: 'نورة', email: 'noura@example.com' }),
    ),
  ).toBeVisible()
  await expect(
    screen(page).getByRole('heading', { name: fillIn(u.owners, { count: 2 }) }),
  ).toBeVisible()
  const noura = card(page, 'noura@example.com')
  await expect(noura).toContainText(u.owner)
  await expect(noura).toContainText(u.status.invited)
  await expect(action(noura, 'نورة', u.changeBranch)).toHaveCount(0)
  expect(errors).toEqual([])
})

test('two managers of one branch see the same orders and offers; an owner’s offer is view only for both', async ({
  page,
  context,
}) => {
  const now = new Date().toISOString()
  const order = (id, number, branchId) => ({
    id,
    number,
    branchId,
    mode: 'pickup',
    status: 'new',
    cancelReason: null,
    customerName: 'سارة',
    customerPhone: '966551234567',
    district: null,
    preferredTime: null,
    notes: null,
    extraItems: null,
    payment: 'card',
    changeNote: null,
    locationUrl: null,
    distanceKm: null,
    subtotal: 30,
    deliveryFee: 0,
    total: 30,
    language: 'ar',
    createdAt: now,
    updatedAt: now,
    items: [],
    history: [],
  })
  const offer = (id, titleAr, createdBy, createdByRole) => ({
    id,
    titleAr,
    titleEn: '',
    detailsAr: '',
    detailsEn: '',
    startsOn: '2026-01-01',
    endsOn: '2099-12-31',
    branchIds: ['al-mahamid'],
    active: true,
    image: null,
    items: [],
    itemCategories: {},
    createdBy,
    createdByRole,
  })
  await page.addInitScript(
    ([orders, offers]) => {
      if (!localStorage.getItem('bayariq-mock-orders')) {
        localStorage.setItem('bayariq-mock-orders', orders)
        localStorage.setItem('bayariq-mock-offers', offers)
      }
    },
    [
      JSON.stringify([
        order('o-1', 'MH-2001', 'al-mahamid'),
        order('o-2', 'KL-2002', 'kilo-14'),
      ]),
      JSON.stringify([
        offer(
          '11111111-1111-4111-8111-111111111111',
          'عرض من المالك',
          owner.id,
          'owner',
        ),
        offer(
          '22222222-2222-4222-8222-222222222222',
          'عرض من المدير',
          manager.id,
          'manager',
        ),
      ]),
    ],
  )
  await openUsers(page)
  await invite(page, NEW_MANAGER, 'المحاميد')

  // The second manager of Al Mahamid comes in through the invite link, in another tab.
  const tab = await context.newPage()
  const errors = []
  tab.on('pageerror', (error) => errors.push(error.message))
  await tab.goto(`./admin.html#type=invite&email=${NEW_MANAGER.email}`)
  await tab.getByLabel(a.login.newPassword).fill('a-good-password')
  await tab.getByRole('button', { name: a.login.newPasswordSubmit }).click()
  await expect(tab.getByRole('heading', { name: a.orders.title })).toBeVisible()

  // The first manager, in the first tab.
  await page.getByRole('button', { name: a.header.signOut }).click()
  await signIn(page, manager)

  for (const panel of [page, tab]) {
    const orders = panel.locator('main:visible')
    await expect(orders).toContainText('MH-2001')
    await expect(orders).not.toContainText('KL-2002')
    await openScreen(panel, 'offers')
    const list = panel.locator('main:visible').getByRole('listitem')
    const ownerOffer = list.filter({ hasText: 'عرض من المالك' })
    await expect(ownerOffer).toContainText(a.offers.readOnlyOwner)
    await expect(ownerOffer.getByRole('button')).toHaveCount(0)
    const managerOffer = list.filter({ hasText: 'عرض من المدير' })
    await expect(managerOffer).toContainText(
      fillIn(a.offers.madeBy, { name: manager.staff.displayName }),
    )
    await expect(
      managerOffer.getByRole('button', {
        name: fillIn(a.offers.pauseLabel, { title: 'عرض من المدير' }),
      }),
    ).toBeVisible()
  }
  // The second manager pauses the first one's offer; the first sees it.
  await tab
    .getByRole('button', {
      name: fillIn(a.offers.pauseLabel, { title: 'عرض من المدير' }),
    })
    .click()
  await expect(
    tab.getByRole('button', {
      name: fillIn(a.offers.resumeLabel, { title: 'عرض من المدير' }),
    }),
  ).toBeVisible()
  await page.reload()
  await openScreen(page, 'offers')
  await expect(
    page.getByRole('button', {
      name: fillIn(a.offers.resumeLabel, { title: 'عرض من المدير' }),
    }),
  ).toBeVisible()
  expect(errors).toEqual([])
})
