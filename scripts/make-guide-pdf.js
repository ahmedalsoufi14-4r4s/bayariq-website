// Turns the branch managers' one-page guide (docs/manager-guide/guide-ar.html) into a PDF to send
// them: docs/manager-guide/manager-guide-ar.pdf. It uses the Chromium that Playwright already
// installed for the browser checks, so nothing new is needed. Run it with
// `node scripts/make-guide-pdf.js` after changing the guide.
import { chromium } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const page = new URL('../docs/manager-guide/guide-ar.html', import.meta.url)
const pdf = fileURLToPath(
  new URL('../docs/manager-guide/manager-guide-ar.pdf', import.meta.url),
)

const browser = await chromium.launch()
const tab = await browser.newPage()
await tab.goto(page.href)
// The fonts load before the page is printed.
await tab.evaluate(() => document.fonts.ready)
const file = await tab.pdf({ path: pdf, format: 'A4', preferCSSPageSize: true })
await browser.close()
// The guide must stay on one page, to print and to read on a phone: the PDF has one
// "/Type /Page" object per page (and one "/Type /Pages", the list of them, which is not counted).
const pages = (file.toString('latin1').match(/\/Type\s*\/Page\b/g) ?? []).length
console.log(`Wrote ${pdf}`)
if (pages !== 1) {
  console.error(`The guide has ${pages} pages: shorten it to one.`)
  process.exitCode = 1
}
