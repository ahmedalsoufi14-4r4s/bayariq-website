# أسواق بيارق الخير الاقتصادية · Aswaq Bayariq Al Khair

The online supermarket of a neighborhood store with four branches in Jeddah: Al Mahamid, Kilo 14, Al Hamdaniyah and Al Harazat (Bayariq Al Tawfiq, pickup only for now). Customers browse categories, search and filter about 19,000 products (each branch shows its own items and prices), keep favorites, choose delivery or pickup and their branch, and send their order to that branch on WhatsApp.

**Live site: [ahmedalsoufi14-4r4s.github.io/bayariq-website](https://ahmedalsoufi14-4r4s.github.io/bayariq-website/)**

<p>
  <img src="docs/screenshots/mobile-ar.jpg" alt="Home page in Arabic on a phone" width="240" />
  <img src="docs/screenshots/mobile-ar-dark.jpg" alt="A category page in Arabic on a phone, dark mode" width="240" />
</p>
<img src="docs/screenshots/desktop-en.jpg" alt="Home page in English on a desktop" width="720" />

## Features

- Arabic first (right to left), with an English switch. The choice is remembered.
- A real store layout with its own pages (hash addresses, so the back button works): home, categories, search results, product pages, the cart, favorites, the branches, and pages for delivery, returns and exchange, privacy and contact. Each page has its own title.
- A supermarket header: a delivery strip on top, a big search bar with live suggestions (photo, name and price, keyboard friendly), a Categories panel, favorites, and the cart with its count and total. On phones a bottom bar holds Home, Categories, Search and the cart.
- On the first visit a dialog asks for delivery or pickup and the branch; "use my location" (optional) suggests the nearest branch that delivers. The choice shows under the header and can be changed at any time.
- About 19,000 products in 19 categories, from the POS stock report of each branch (Al Mahamid about 6,500, Kilo 14 11,500, Al Hamdaniyah 8,800, Al Harazat 8,600), loaded one category at a time. Each branch shows only what it has in stock, at its own price; prices include 15% VAT. A product the chosen branch does not sell says so and lists the branches that have it, and the cart follows a change of branch. The search ignores Arabic letter variants (أ إ آ, ة, ى) and diacritics, and understands common English words.
- Category pages with a brand filter (brands read from the start of the product names), price ranges, sorting (featured and photos first, price both ways, name), the count and "show more". Product pages with a big picture, the size and brand read from the name, a quantity stepper, Add to cart, a heart, a share button and similar products.
- Product cards with a small round "+" that becomes a "− qty +" stepper. Products without a photo show a light grey drawing of what their name says (a sack for rice, a mug for tea), never something misleading.
- Favorites, and "order your last order again".
- Delivery rules by distance: 5 SAR up to 3 km (about 5 to 10 minutes), 10 SAR up to 5 km (about 15 minutes), from 20 SAR, free from 200 SAR, with a progress bar to free delivery in the cart. A branch that only offers pickup says so, and asking for delivery from it offers pickup or the nearest branch that delivers. The location is never saved or sent, except as a map link with a delivery order the customer sends (saved with the order and put in its WhatsApp message).
- The cart page: steppers, a note for items that are not listed, the subtotal, the delivery fee, the total (prices include VAT), payment at the door (cash, with the change needed, or card), and "Send order via WhatsApp", which opens WhatsApp with a ready message for the chosen branch.
- Every order is saved (Supabase) before WhatsApp opens: it gets a short number like `MH-1024`, which the WhatsApp message and a confirmation screen show. A mobile number is required, a hidden field and limits per number keep robots out, and if the database does not answer the WhatsApp order still goes out. Order data is deleted after 12 months.
- A control panel for the staff (`admin.html`, invite-only sign-in, Arabic and English, not listed by search engines): the live orders of their branch (owners: all four), with a sound and a badge for new ones, filters, the details (call or WhatsApp the customer) and the status steps, each kept with who and when. A second screen sets each branch's delivery on or off, fees and zones, minimum order, free-delivery amount and opening hours; the shop follows them and the database refuses any order that goes against them. A third screen makes offers in five simple steps (name and picture, products from one search box, days on a calendar, branches, a preview of how the shop will show it; products at their usual prices: no special prices in version 1, the POS's own offer items are the ones with a price) and a fourth chooses each branch's featured products and their order; the home page and the chat follow them. See [docs/admin-plan.md](docs/admin-plan.md).
- Product photos from Open Food Facts, Open Beauty Facts and Open Products Facts, each credited on a "Photo credits" page linked from the footer. A photo is used only when the brand, the product and the size are the same.
- Offers with a first and a last day, made in the control panel (or `offers.json` while the database does not answer). Each offer has a page listing its products at their usual prices; expired offers hide themselves, and without offers the band is not shown.
- A full footer: departments, branches, customer service, the social accounts, and the legal details (the company, its commercial registration and VAT number, and payment by cash or card), which every info page repeats. The delivery, returns (3 days, with the invoice) and privacy pages are approved by the store.
- A quick-answer chat helper behind the red button in the corner: opening hours, branches, delivery, how to order, offers, featured products, contacting a branch, payment, returns, and "do you have X?" with an Add to cart button. No AI and no server: every answer comes from the data files.
- A short guided tour behind "Help": search, categories, delivery or pickup, Add to cart, the cart, favorites and the chat. It never starts by itself.
- The store's own colors, sampled from its logo, in a 60-30-10 split: white `#ffffff`, the logo green `#048157` and red (`#e00000`, a touch deeper than the logo's `#fb0000` so white text on it passes AA), defined once as color tokens in `src/index.css`, with a dark mode that keeps the same split.
- The catalog stays clean and light; the motion lives in the home page's rotating banner (floating glows, a sliding star pattern and moving waves). Every card, button, link and input reacts to the mouse (and cards to a tap on phones). All motion is off for people who ask their device for less. Keyboard friendly, AA contrast checked on every piece of text.
- Lighthouse mobile (local production build): 100 for Accessibility, Best Practices and SEO on every page. Performance: the home page 92 to 96, the cart and info pages 100, a category page opened from a link about 90 and a product page about 88 (their first photo can only load once the page has its product list).

## Tech

React and Vite, plain JavaScript, Tailwind CSS. The content is in JSON files; Supabase (Postgres, Auth, Realtime) keeps the orders and runs the control panel, and the shop keeps working from its files when it does not answer. Unit tests with Vitest, browser checks with Playwright (Chromium). Hosted on GitHub Pages.

## Run it locally

You need Node.js 22.

```sh
npm install
npm run dev        # http://localhost:5173/bayariq-website/
```

| Command                | What it does                                                                                                                                                                |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`          | Starts the development server.                                                                                                                                              |
| `npm run build`        | Builds the site into `dist/`.                                                                                                                                               |
| `npm run lint`         | Checks the code with ESLint.                                                                                                                                                |
| `npm run format:check` | Checks the formatting with Prettier (`npm run format` fixes it).                                                                                                            |
| `npm test`             | Runs the unit tests (routes, cart, WhatsApp message, payment, branch choice, delivery, Arabic search, brands and sorting, favorites, JSON-LD, chat).                        |
| `npm run check`        | Builds the site and runs the Playwright checks in Arabic and English at 360 px and 1280 px.                                                                                 |
| `npm run images`       | Remakes the logo files (from `photos/logo.png`), the photos (from `photos/`), the share image, the iPhone icon and the README screenshots (`-- --screenshots`: only those). |
| `npm run products`     | Remakes the product files in `public/data/`, `attara-moves.md` and `price-check.md` from the branch files in `data-source/branches/`.                                       |

The first `npm run check` needs Chromium: `npx playwright install chromium`.

## Change the content

All content lives in `src/data/`, `src/i18n/` and, for the products, `data/`. Nothing in the components needs to change.

| File                             | Holds                                                                                                                                                                                                                                                                                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/data/store.json`            | Store name, website, social links, the company with its commercial registration and VAT number, payment (cash or card, change notes), return period, the delivery rules, and the branches: name, district, phone, WhatsApp number, opening hours, address, map link and coordinates, photo. A branch with `"active": false` is hidden everywhere. |
| `data-source/branches/`, `data/` | The products of each branch from the POS stock reports (prices with 15% VAT), and which are featured, hidden, checked, moved into Attara or placed by keyword rules ([data/README.md](data/README.md)). Run `npm run products` after a change.                                                                                                    |
| `src/data/searchWords.json`      | Words people type and the word the product names use for them, like "milk" and "حليب".                                                                                                                                                                                                                                                            |
| `public/data/photo-credits.json` | The product photos: product id and name, source, link and license. The store's own photos have the source "Bayariq Al Khair (own photo)" and no link or license. A product with a line here shows `public/images/products/<id>.webp`. Run `npm run products` after a change.                                                                      |
| `src/data/categories.json`       | Categories, each with the name of its icon (`src/components/Icons.jsx`) and the tint behind it on the home page.                                                                                                                                                                                                                                  |
| `src/data/brandSkipWords.json`   | Generic words (حليب, جبنة, طازج…) skipped when the brand is read from the start of a product name, for the brand filter.                                                                                                                                                                                                                          |
| `src/data/placeholderArt.json`   | Which drawing a product without a photo gets, from the first words of its name (`src/components/ProductDrawing.jsx`).                                                                                                                                                                                                                             |
| `src/data/offers.json`           | Offers with a last day (`validUntil`, `YYYY-MM-DD`); the fallback for the offers made in the panel.                                                                                                                                                                                                                                               |
| `src/data/tour.json`             | The steps of the tour behind "Help": their order and the element each one points at.                                                                                                                                                                                                                                                              |
| `src/i18n/ar.json`, `en.json`    | Every text on the page, in Arabic and English.                                                                                                                                                                                                                                                                                                    |

Originals of photos go in `photos/` and in the list in `scripts/make-photos.js`; `npm run images` makes the WebP files in `public/images/`. `npm run check` fails if a photo is missing, over 200 KB or not WebP. Product photos are 400 × 400 px WebP files under 40 KB in `public/images/products/`, with no metadata (no EXIF or GPS location), and the check also fails if one is not in `photo-credits.json` or carries metadata. The store's phone photos of featured products go in `photos/featured/`, which is not committed: only their finished WebP files are.

Values tagged `NEEDS-AHMED` are still missing. The site hides them or shows "قريبًا / Coming soon" until they are filled in. [NEEDS_FROM_AHMED.md](NEEDS_FROM_AHMED.md) lists them all.

## Project structure

```text
src/
  pages/       the pages: home, category, search, product, cart, favorites, branches, info pages
  router/      the small router for the # addresses, links and page titles
  sections/    the offers band and the photo credits page
  components/  smaller parts (header, search, banner, cards, filters, dialogs, order form, chat)
  branch/      delivery or pickup and the branch, saved in the browser
  cart/        cart and last order, saved in the browser
  favorites/   favorite products, saved in the browser
  products/    loading the products, one category at a time
  tour/        the tour behind "Help"
  i18n/        language switch and all texts
  lib/         pure functions with unit tests
  data/        store details, categories, offers, tour steps, search words, brand and drawing rules
e2e/           Playwright browser checks
data-source/   the branch item files from the POS that `npm run products` reads
data/          the rules and lists for the products (featured, hidden, categories)
extras/        kept, but not part of the site (the Nafhat Bun products)
photos/        the original photos and logo
scripts/       makes the images and the product files
public/        favicon, share image, fonts, photos, product files
```

## Deployment

Every push to `main` runs [.github/workflows/deploy.yml](.github/workflows/deploy.yml): lint, formatting, unit tests and the browser checks. Only when they all pass does it publish `dist/` to GitHub Pages. A mistake in a data file therefore never reaches the live site.

One-time setting in the repository: **Settings → Pages → Build and deployment → Source: GitHub Actions**.

## Credits

- Font: [IBM Plex Sans Arabic](https://github.com/IBM/plex) by IBM, SIL Open Font License ([public/fonts/OFL.txt](public/fonts/OFL.txt)).
- Icons: [Heroicons](https://heroicons.com) by Tailwind Labs, MIT license. The category icons and drawings are made for this site.
- Product photos: [Open Food Facts](https://world.openfoodfacts.org), [Open Beauty Facts](https://world.openbeautyfacts.org), [Open Products Facts](https://world.openproductsfacts.org) and their contributors, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/), with the background removed (the changed photos have the same license). Every photo is listed in [public/data/photo-credits.json](public/data/photo-credits.json).
