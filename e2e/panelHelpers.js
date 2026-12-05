// What the panel's browser tests share: opening admin.html, signing in with a test login (the
// panel's in-memory backend, src/lib/backend/adminMock.js) and going to a screen.
import { readFileSync } from 'node:fs'
import { expect } from './test.js'

const readAdminTexts = (language) =>
  JSON.parse(
    readFileSync(
      new URL(`../src/i18n/admin.${language}.json`, import.meta.url),
      'utf8',
    ),
  )
export const admin = { ar: readAdminTexts('ar'), en: readAdminTexts('en') }

// Opens the panel in a language. Gives the list that collects every console error and uncaught
// page error.
export async function openPanel(page, language = 'ar') {
  const errors = []
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text())
  })
  page.on('pageerror', (error) => errors.push(error.message))
  await page.addInitScript(
    (value) => localStorage.setItem('bayariq-language', value),
    language,
  )
  await page.goto('./admin.html')
  return errors
}

export async function signIn(page, account, language = 'ar') {
  const login = admin[language].login
  await page.getByLabel(login.email).fill(account.email)
  await page.getByLabel(login.password, { exact: true }).fill(account.password)
  await page.getByRole('button', { name: login.submit, exact: true }).click()
  await expect(
    page.getByRole('heading', { name: admin[language].orders.title }),
  ).toBeVisible()
}

// Goes to a screen of the panel ('settings', 'offers', 'featured'), and waits for its title.
export async function openScreen(page, name, language = 'ar') {
  const texts = admin[language]
  await page
    .getByRole('navigation', { name: texts.nav.label })
    .getByRole('button', { name: texts.nav[name], exact: true })
    .click()
  await expect(
    page.getByRole('heading', { name: texts[name].title, level: 1 }),
  ).toBeVisible()
}

// The buttons and fields on the screen in view that are smaller than 44 px (the panel is used with
// a thumb). The file input that is never shown, and radio buttons and checkboxes that sit inside a
// label that is itself 44 px tall, are not counted.
export async function smallTargets(page) {
  return page
    .locator('main:visible')
    .locator(
      'button:visible, select:visible, input:visible:not([type="file"]):not([type="radio"]):not([type="checkbox"]), textarea:visible, summary:visible',
    )
    .evaluateAll((elements) =>
      elements
        .map((element) => {
          const box = element.getBoundingClientRect()
          return {
            name:
              element.getAttribute('aria-label') ||
              element.textContent.trim().slice(0, 40),
            width: Math.round(box.width),
            height: Math.round(box.height),
          }
        })
        .filter((item) => item.width < 43.5 || item.height < 43.5),
    )
}
