import { availableParallelism } from 'node:os'
import { defineConfig } from '@playwright/test'

const SITE_ORIGIN = 'http://localhost:4173'
const SITE_URL = `${SITE_ORIGIN}/bayariq-website/`

// Playwright's own default is one browser per two CPU cores. On a computer with many cores that
// is so many browsers at once that they slow each other down until tests time out, and they all
// ask the one `vite preview` server for the product files at the same time (the chat and the
// photo checks load every category), so at most 3. A smaller computer, like GitHub's (4 cores, so
// 2), keeps its lower default.
const PLAYWRIGHT_DEFAULT_WORKERS = Math.max(
  1,
  Math.floor(availableParallelism() / 2),
)

// Browser checks run in Chromium against a fresh production build served by `vite preview`.
// Port 4173 keeps them away from the dev server on port 5173. The build is the e2e one: in its
// own folder (dist-e2e/) and with the in-memory backend (.env.e2e), so tests never write orders
// into the real database and the deploy builds the real site separately.
export default defineConfig({
  testDir: './e2e',
  // On GitHub each failed test also becomes an annotation on the run's summary page, so the
  // failure can be read there without opening the whole log.
  reporter: process.env.GITHUB_ACTIONS ? [['list'], ['github']] : 'list',
  // A test that is only slow because the computer is busy gets 45 s instead of 30.
  timeout: 45_000,
  workers: Math.min(3, PLAYWRIGHT_DEFAULT_WORKERS),
  // Every wait is for an element or a state, never a fixed time. 5 s (the default) was too short
  // for the ones that need every category file (the chat's product answers) when other browsers
  // were busy, so they get 15 s: they still end the moment the element is there.
  expect: { timeout: 15_000 },
  use: {
    baseURL: SITE_URL,
    // Tests act like a visitor who asked for less motion, so they never wait for animations.
    // e2e/polish.spec.js turns motion back on to check the animations.
    reducedMotion: 'reduce',
    // Tests start as a returning visitor who has already chosen delivery from the Al Mahamid
    // branch, so the first-visit branch chooser never covers the page. Same key as in
    // src/branch/BranchChoiceProvider.jsx. e2e/branch.spec.js starts with empty storage to test
    // the chooser itself.
    storageState: {
      cookies: [],
      origins: [
        {
          origin: SITE_ORIGIN,
          localStorage: [
            {
              name: 'bayariq-branch-choice',
              value: JSON.stringify({
                method: 'delivery',
                branchId: 'al-mahamid',
              }),
            },
          ],
        },
      ],
    },
  },
  webServer: {
    command:
      'npm run build:e2e && npm run preview -- --outDir dist-e2e --port 4173 --strictPort',
    url: SITE_URL,
    reuseExistingServer: false,
  },
})
