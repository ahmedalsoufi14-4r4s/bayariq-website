// The panel's Users screen (Stage F), against the in-memory backend (src/lib/backend/adminMock.js,
// which follows the rules of the database functions and the two Edge Functions): owners only,
// invite a branch manager, the invite link, change a manager's branch, turn a login off and on.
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
  await screen(page).getByLabel(u.name).fill(name)
  await screen(page).getByLabel(u.email).fill(email)
  await screen(page).getByRole('radio', { name: branch }).check()
  await screen(page).getByRole('button', { name: u.send, exact: true }).click()
}

const noSideways = async (page) =>
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0)

test('only an owner has the Users screen', async ({ page }) => {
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
  await expect(me.getByRole('button')).toHaveCount(0)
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
  await screen(page).getByLabel(u.name).fill(NEW_MANAGER.name)
  await screen(page).getByLabel(u.email).fill('saeed')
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

  // Their sign-in is refused, with a sentence that says why. The mock keeps its people in
  // localStorage, so the manager's browser gets them from this one.
  const people = await page.evaluate(() =>
    localStorage.getItem('bayariq-mock-staff'),
  )
  const other = await browser.newContext({ baseURL: page.url() })
  await other.addInitScript(
    (value) => localStorage.setItem('bayariq-mock-staff', value),
    people,
  )
  const managerPage = await other.newPage()
  await openPanel(managerPage)
  await managerPage.getByLabel(a.login.email).fill(manager.email)
  await managerPage
    .getByLabel(a.login.password, { exact: true })
    .fill(manager.password)
  await managerPage
    .getByRole('button', { name: a.login.submit, exact: true })
    .click()
  await expect(managerPage.getByRole('alert')).toContainText(
    a.errors.account_off,
  )
  await other.close()

  // Undo turns them on again.
  await screen(page).getByRole('button', { name: u.undo }).click()
  await expect(message(page, fillIn(u.done.on, { name }))).toBeVisible()
  await expect(theManager).toContainText(u.status.active)
  expect(errors).toEqual([])
})

test('on a phone: the Users screen and the invite form fit at 360 px with big targets (screenshots)', async ({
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
  await screen(page).getByRole('button', { name: u.cancel }).click()

  const name = manager.staff.displayName
  await card(page, manager.email)
    .getByRole('button', {
      name: fillIn(u.actionLabel, { action: u.turnOff, name }),
    })
    .click()
  await noSideways(page)
  await page.screenshot({ path: 'screenshots/panel-users-confirm-ar-360.png' })
  expect(errors).toEqual([])
})

test('the Users screen in English at 1280 px', async ({ page }) => {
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
