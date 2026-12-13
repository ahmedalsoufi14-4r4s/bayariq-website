import { existsSync, readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import allBranchesStore from './src/data/store.json' with { type: 'json' }
import { withActiveBranches } from './src/lib/branches.js'
import { buildStoreJsonLd } from './src/lib/structuredData.js'
import { hashProducts, readSiteProducts } from './scripts/lib/productData.js'

const store = withActiveBranches(allBranchesStore)

// A tiny Vite plugin: when a component imports src/data/store.json, it gets the store without
// its hidden branches ("active": false). They are left out here, while the site is built, so
// nothing about them reaches the site, not even inside the JavaScript file.
// Vite calls load() for every file it is about to read; returning text replaces the file.
function hideInactiveBranches() {
  return {
    name: 'hide-inactive-branches',
    enforce: 'pre',
    load(id) {
      if (id.endsWith('/src/data/store.json')) return JSON.stringify(store)
    },
  }
}

// A tiny Vite plugin: adds the store's JSON-LD (see src/lib/structuredData.js) to the
// <head> of index.html, so search engines can read it without running JavaScript.
// The photo credits page is not about the store, and the drivers' screen is not for search
// engines, so they go without.
function storeStructuredData() {
  return {
    name: 'store-structured-data',
    transformIndexHtml(html, { path }) {
      if (
        path.endsWith('/photo-credits.html') ||
        path.endsWith('/driver.html')
      ) {
        return
      }
      // Escaping "<" means no text in store.json can ever close the <script> tag early.
      const json = JSON.stringify(buildStoreJsonLd(store)).replaceAll(
        '<',
        '\\u003c',
      )
      return [
        {
          tag: 'script',
          attrs: { type: 'application/ld+json' },
          children: json,
          injectTo: 'head',
        },
      ]
    },
  }
}

// A tiny Vite plugin: stops the build when the product files in public/data/ are not the data the
// database holds, so the site never shows other products or prices than place_order charges.
// data/product-sync.json is written by `npm run sync-products` after each upload. Before the
// first upload there is nothing to compare with, so the build only warns.
function productDataMatchesDatabase() {
  const readJson = (path) =>
    JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'))
  return {
    name: 'product-data-matches-database',
    apply: 'build',
    buildStart() {
      const dataHash = hashProducts(readSiteProducts(readJson))
      if (readJson('public/data/catalog.json').dataHash !== dataHash) {
        this.error('public/data/ was changed by hand: run npm run products.')
      }
      if (!existsSync(new URL('data/product-sync.json', import.meta.url))) {
        this.warn(
          'The products were never uploaded: run npm run sync-products.',
        )
        return
      }
      const synced = readJson('data/product-sync.json')
      if (synced.dataHash !== dataHash) {
        this.error(
          `The database holds products ${synced.version}, public/data/ is newer: run npm run sync-products and commit data/product-sync.json.`,
        )
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  // GitHub Pages serves the site from /<repo-name>/, so every asset path needs this prefix.
  base: '/bayariq-website/',
  plugins: [
    react(),
    tailwindcss(),
    hideInactiveBranches(),
    storeStructuredData(),
    productDataMatchesDatabase(),
  ],
  build: {
    // Four pages, each with its own HTML file: the shop, the photo credits, the control panel
    // (admin.html, for staff, see docs/admin-plan.md) and the delivery drivers' screen (driver.html).
    rolldownOptions: {
      input: ['index.html', 'photo-credits.html', 'admin.html', 'driver.html'],
    },
  },
  test: {
    // Vitest unit tests live next to the code in src/. The Playwright tests in e2e/ run with `npm run check`.
    include: [
      'src/**/*.test.js',
      'scripts/**/*.test.js',
      'supabase/functions/**/*.test.js',
    ],
  },
})
