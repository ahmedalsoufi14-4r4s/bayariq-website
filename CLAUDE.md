# Bayariq Al Khair Supermarket Website

## Project
- Real website for أسواق بيارق الخير الاقتصادية (Aswaq Bayariq Al Khair), a supermarket in Jeddah, Saudi Arabia, with four branches: Al Mahamid (المحاميد), Kilo 14 (كيلو 14), Al Hamdaniyah (الحمدانية), and Al Harazat (الحرازات), whose sign says أسواق بيارق التوفيق التجارية, so it is shown as "أسواق بيارق التوفيق التجارية - فرع الحرازات" (`getBranchLabel` in `src/lib/branches.js`, `useBranchLabel()` in components). Al Harazat is pickup only for now (`"delivers": false`): delivery comes from the other three. The company behind the store is شركة بيارق التوفيق التجارية (commercial registration 7008534708, VAT number 311062246800003). The store belongs to Ahmed's family.
- Developer: Ahmed, a software engineering student. He must be able to read and explain every line, so keep the code simple, readable and well named.
- Goal: a fast, professional, mobile-first online supermarket (like Danube or Panda) where customers browse categories, search, filter and compare products, keep favorites, choose delivery or pickup and their branch, and send their order on WhatsApp to that branch.
- This rebuilds an older HTML/CSS/JS version (in `old/`, if present). Use it only to see which features it had (language switch, search, category filter, product popup, offers timer, dark mode, map). Do not copy its code.

## Tech
- React + Vite, JavaScript (no TypeScript), Tailwind CSS.
- No backend, database or payments. All content lives in JSON files: in `src/data/`, and the products in `public/data/` (made from `data/` by `npm run products`, loaded with `fetch` one category at a time).
- Hosting: GitHub Pages through GitHub Actions. Set Vite `base` to the repo name.
- Pages use hash addresses (`#/category/dairy`), handled by a small router of our own instead of a library: the routes and address helpers are pure functions in `src/lib/routes.js`, and `src/router/` reads the address with `useSyncExternalStore`, gives `useRouter()` (`route`, `navigate`) and `<Link>`, remembers how far each page was scrolled for the back button, moves focus to the new page's `h1`, and sets each page's tab title (`usePageTitle`). Filters and sorting live in the address with `navigate(…, { replace: true })`.
- Pages (`src/pages/`): home, category, search, product (`#/product/<id>?category=<id>`, the category tells it which file to load), cart, favorites, branches, and the info pages delivery, returns, privacy and contact; anything else shows "page not found".
- Tests: Vitest for pure logic only (the product build: branch merging, names, units, categories and price checks, plus the generated files against the branch files; branch prices, routes, cart totals and merging, WhatsApp message, payment and change notes, branch names and choice, branch and delivery rules, free-delivery progress, Arabic search, brands, sizes, sorting and price filters, placeholder drawings, favorites, JSON-LD, chatbot matching and answers, tour placement).
- Browser checks: Playwright (Chromium), tests in `e2e/`.
- Ask before adding any dependency not listed here. Prefer none.

## Languages
- Arabic is the default (`lang="ar"`, `dir="rtl"`). English is available through a toggle. Save the choice in localStorage.
- All UI text comes from `src/i18n/ar.json` and `src/i18n/en.json`. No hard-coded text in components.
- Use logical Tailwind classes (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`, `text-start`) so RTL and LTR both work.
- Font: IBM Plex Sans Arabic (covers Arabic and Latin).
- Arabic copy: clear Modern Standard Arabic, warm and short. Prices in SAR (ر.س).

## Content rules
- Never invent real store facts (phone, prices, hours, address, delivery). Use placeholders tagged `NEEDS-AHMED` until Ahmed provides them (see "Things that need Ahmed").
- Images: the store's own photos or free-license images only. WebP, under 200 KB, lazy-loaded, with alt text in both languages.
- Product photos come only from Open Food Facts and its sister databases Open Beauty Facts and Open Products Facts (bulk data file and AWS image bucket, never API scraping), or from the store's own photos in `photos/featured/` (credited as "Bayariq Al Khair (own photo)"). That folder is git-ignored: the phone originals never go into the repository, only their finished WebP files, with all metadata (EXIF, GPS location) stripped. The branch photos already in `photos/` stay as they are. A photo from a manufacturer's website is "all rights reserved", so it is used only after the company gave permission (NEEDS_FROM_AHMED.md says which ones are waiting). When a POS export with barcodes arrives, match by exact barcode first. Never from other stores, marketplaces or search results. A photo is used only when the brand, the product and the size are the same, and the variant and the size are printed on the pack in the photo (or on another photo of the same barcode): if in doubt, no photo. No photos with another shop's price sticker, a readable expiry date or a hand. 400 × 400 px WebP on white, under 40 KB, in `public/images/products/<id>.webp`, and always listed in `public/data/photo-credits.json` (the source and license the "Photo credits" page shows).

## Data files
- `store.json`: store names (ar/en), website, social links, the company (`company_ar`/`_en`), `commercialRegistration` (the unified national number) and `vatNumber` (the footer and every info page show them, `LegalDetails.jsx`), `payment` (`methods`: cash and card, and `changeNotes`: 50, 100, 200, 500), `returnDays` (3), `delivery` (zones with their fees and delivery times `time_ar`/`time_en`, minimum order, free delivery, hours) and `branches`: one entry per branch with id, `active`, name (ar/en), district (ar/en), phone, whatsapp (international digits only, like 9665XXXXXXXX), opening hours (`hours` rows plus the short `openingHours` form for search engines), address, Google Maps link, `latitude` and `longitude` (for the map and the distances), `delivers` (true or false) and `photo`. Every detail Ahmed has not given yet is `NEEDS-AHMED`. A branch with `"active": false` is taken out while the site is built (a plugin in `vite.config.js`), so it is not even in the JavaScript file.
- `categories.json`: id, name_ar, name_en, icon (the name of a category icon in `src/components/Icons.jsx`, like `milk`), tint (`leaf`, `mint` or `mist`, the tile behind the icon on the home page). The category `spices` is the Attara category (عطارة).
- `brandSkipWords.json`: the generic words (حليب, جبنة, طازج…) skipped when the brand is read from the start of a product name (`getBrand` in `src/lib/catalog.js`). The brand filter of a category page lists the brands with at least 3 products. Add a word here when a generic word shows up as a brand.
- `placeholderArt.json`: which drawing (in `src/components/ProductDrawing.jsx`) a product without a photo gets, from the first one or two words of its name (`رز` → a sack, `شاي` → a mug); a name that matches nothing gets a plain box. A drawing never shows something the product is not.
- Products: the source is `data-source/branches/` (one file per branch, from the POS stock reports of 29 Nov 2026; its README explains every field). **Their `price` already includes 15% VAT: never add VAT again.** A branch shows an item only when `inStock` is true and `price` is not null, at its own price. `npm run products` (`scripts/build-products.js`, pure helpers in `scripts/lib/` with tests) writes `public/data/catalog.json` (categories with counts per branch, the featured products, `vatIncluded: true`) and one `public/data/products/<category>.json` per category. A product appears once: id (unique; the POS reuses some codes, split into `code-2`), name (Arabic only; the 22 Nov website name when the POS name only adds a carton count; for the other names with a leading count like "24 * 330 مل", `scripts/lib/cartonCounts.js` learns from the 22 Nov names whether to drop it, checks itself on a held-out fifth of them (the build stops below 97% agreement), and lists the names it is not sure about at the top of `price-check.md`, answered in `data/checked-carton-counts.json`), category, unit (a key of `products.units`: `piece`, `kg` = price per kilo, `bundle`, `carton`…), `prices: { 'kilo-14': 16.5, … }` for the branches that have it, `featured`, and `image` when the photo is of that product. Categories: the 22 Nov data, then `data/category-rules.json`, the POS group and the suggested category, else the catch-all `other` (`chooseCategory`). Price checks hide flagged products until the family checks them (`price-check.md`, `data/checked-prices.json`). Never load all the products as one file. The POS PDFs and `data/*.xlsx` are git-ignored. **The next update should come as an Excel export of the same report.**
- The site shows only what the chosen branch sells (`forBranch` in `src/lib/branchProducts.js`, applied in `ProductsProvider.jsx`): home rows, categories, search, the chat and the counts. A product page for an item the branch does not sell says "غير متوفر في هذا الفرع" and lists the branches that have it, with their prices. The cart keeps every branch's prices, follows a change of branch at once, and flags what the new branch does not sell (left out of the total, "remove the unavailable products", and the order cannot be sent until they are gone). Before a branch is chosen, products show their lowest price as "من …". Prices of products sold by the kilo say "للكيلو"; "الأسعار شاملة ضريبة القيمة المضافة 15%" shows in the cart, on product pages and next to the total in the WhatsApp message.
- `photo-credits.json` (in `public/data/`): productId, productName, sourceName, sourceUrl, originalUrl, license. The store's own photos have sourceName "Bayariq Al Khair (own photo)", originalUrl the path of the original on Ahmed's computer (`photos/featured/<file>`, not committed), and no sourceUrl or license; the credits page shows them in their own group. `npm run products` keeps this file. The credits page is a second HTML page (`photo-credits.html`, `src/credits.jsx`).
- `searchWords.json`: words people type and the word the product names use ("milk" to "حليب").
- Nafhat Bun (نفحة بن) is not part of the site. Its data is kept in `extras/nafhat-bun/`, outside `public/`.
- `offers.json`: id, title_ar, title_en, details_ar, details_en, image, validUntil (ISO date). Hide expired offers automatically.

## WhatsApp order
- Delivery or pickup and the branch are one choice for the whole site (`src/branch/`, `src/lib/branchChoice.js`, saved in localStorage as `bayariq-branch-choice`): a dialog asks on the first visit (with an optional "use my location" that suggests the nearest branch, or the nearest one that delivers), the bar under the header shows it ("التوصيل من: فرع المحاميد") and changes it, and the cart uses it.
- Customers add products to a cart (saved in localStorage, each item with a copy of its product; opening the cart page loads today's prices), change quantities with steppers, and write a note for items that are not listed. The cart page (`#/cart`) shows the subtotal, the delivery fee by zone, a "باقي X ريال للتوصيل المجاني" progress bar, the 50 SAR minimum, and the order form.
- Order form: delivery or pickup and the branch (from the choice above), payment at the door (cash or card, both required; for cash "هل تحتاج صرف؟" with "no, exact amount" or change from the notes larger than the most the order can cost, `src/lib/payment.js`), name, district, preferred time, notes. "الأسعار شاملة ضريبة القيمة المضافة" sits under the totals.
- A branch that does not deliver is still listed for delivery, marked "للاستلام فقط". Asking for delivery from it (in the dialog or the cart) shows "التوصيل غير متاح من هذا الفرع حاليًا، وسيتوفر قريبًا. يمكنك الاستلام من الفرع أو اختيار فرع آخر للتوصيل." with one tap to pickup or to the nearest branch that delivers (`PickupOnlyNotice.jsx`, `getDeliveryAlternative` in `src/lib/branchChoice.js`), and the order cannot be sent until one is chosen.
- The last order sent is saved (`bayariq-last-order`); "اطلب طلبك السابق" on the home and cart pages adds it to the cart again. Favorites (the heart on cards and product pages) are saved as `bayariq-favorites` and listed on `#/favorites`.
- "Send order" builds a clear message in the current language with items, quantities, an estimated total (priced items only), the customer details, the payment ("الدفع: كاش، يحتاج صرف من 500 ريال", "الدفع: كاش، المبلغ مضبوط" or "الدفع: شبكة") and the chosen branch, then opens `https://wa.me/<that branch's number>?text=<encoded message>`. "Send order" stays disabled until the chosen branch has a real WhatsApp number.
- Delivery (rules in `store.json`, logic in `src/lib/delivery.js`): 5 SAR up to 3 km (about 5 to 10 minutes), 10 SAR from 3 to 5 km (about 15 minutes), nothing further; minimum 20 SAR, free from 200 SAR. "Use my location" is optional: the distance is a straight line measured in the browser, too far suggests pickup or the nearest branch that delivers, and the map link goes into the WhatsApp message. The location is never saved or sent anywhere else.
- Keep the message builder, the branch rules and the delivery rules pure functions in `src/lib/` with unit tests.

## Quick-answer chatbot
- No AI, no server, no new dependencies. Every answer comes only from `store.json`, `offers.json` and the products, never invented. A NEEDS-AHMED detail is answered with a polite "coming soon"; a branch with a real WhatsApp number gets a button to message that branch.
- From md up a red chat button in the bottom corner (end side) opens a non-modal `<dialog>` (`show()`, not `showModal()`), so the page still scrolls and the cart still works; on phones the chat is the "اسأل" item of the bottom bar (its visible word starts the button's full name, "اسأل مساعد بيارق"), and the panel opens right above the bar. Whether it is open lives in `App.jsx`, because both buttons open it. The panel sits below the sticky header and never covers the cart button; the dialogs open above it (top layer). From md up the footer has extra bottom padding so the button never hides its text.
- Topic chips: opening hours, branches and locations, delivery, how to order, current offers, featured products, contact a branch, payment (cash or card, with change) and returns (3 days, with the invoice). Typed questions about the social accounts are answered too ("coming soon"). Branch topics ask which branch first (one chip per branch), unless the question names one. Final answers end with an "other questions" chip; greetings, thanks and unmatched questions show the topic chips again. Found products link to their page, and "open the cart" leads to the cart page.
- Typed questions match simple Arabic and English keywords after the product search's `normalizeText` (plus Arabic digits). "Do you have X?" uses the product search (`filterProducts`), waits until every category has loaded (`needsProducts` says which questions need that), and shows matches with Add to cart; a product not on the list points to the cart's box for unlisted items.
- Pure logic: `src/lib/chatQuestions.js` (`matchQuestion`: what was asked) and `src/lib/chatAnswers.js` (`buildAnswer`: the answer), with unit tests, so an AI can replace them later. Messages store the question, and the answer is built at render time, so the whole conversation follows the language switch.
- Motion: the panel slides up from the button, messages pop in, typing dots play before each answer; with reduced motion nothing moves and answers show at once. Messages are in a `role="log"` live region; the whole bot works with the keyboard; Escape closes it and focus returns to the chat button.

## Tour of the site (Help)
- Built by hand, no dependency. It never starts by itself: only the "مساعدة" (Help) buttons in the bar under the header and in the footer start it (`startTour()`). The steps (order, CSS selector of the element, icon) are in `src/data/tour.json`: search, categories, delivery or pickup, add to cart, cart, favorites, chat; all text is under `tour` in `ar.json` and `en.json`. Elements the tour points at carry `data-tour="…"`; when two exist (the cart in the header and in the bottom bar) the visible one is used (`src/tour/findTarget.js`). A step whose element is missing (no product cards on the page) is left out.
- `src/tour/TourProvider.jsx` gives `startTour()`; `src/components/TourGuide.jsx` draws it; the placement math is in `src/lib/tourPosition.js` with unit tests.
- It is a `showModal()` dialog: above everything, announced by screen readers (each step is read from an `aria-live` region), focus on "Next", Escape skips. Afterwards the page scrolls back to where it was and focus returns to the Help button. The chat panel steps aside while it runs.
- The spotlight is a box whose very wide shadow dims the page; it and the tooltip glide between steps (translate, width, height, like the sort pill), the tooltip is a card and the spotlight's ring glows on hover and tap. The tooltip stays on screen at 360 px (under, above, or at the bottom), and everything is instant with reduced motion.
- Every Playwright test starts with delivery from Al Mahamid chosen (`storageState` in `playwright.config.js`), so the first-visit branch dialog never covers the page; `e2e/branch.spec.js` and a few others start empty to test it.

## Store layout
- A thin delivery strip on top ("التوصيل من 5 ريال، ومجاني فوق 200 ريال", from `store.json`), then a sticky green header: logo, "الأقسام" (opens every category in a side panel), a big search bar with live suggestions (photo or drawing, name, price; arrow keys, Enter and Escape, an ARIA combobox), language, theme, favorites and the cart with its count and total. Under it a white bar with the delivery or pickup choice, the branches page and Help.
- On phones the search gets its own row and a bottom bar holds Home, Categories, Search, the chat ("اسأل") and the cart; the page leaves room for it.
- Home: one rotating banner (delivery, Attara, featured products; pause button, dots, never moves with reduced motion), the last order, category tiles, then rows of products (featured, then the main categories, never the same product twice: `rowProducts` in `src/lib/catalog.js`) that load when they come near, with "عرض الكل". Below 640px the banner is short (no pictures, which are not even loaded there, the store's name only for screen readers, and no "choose your branch" button, which the branch bar right above already has), so at 360 × 740 the category tiles start on the first screen; from 640px up it is unchanged. The rows scroll sideways with snap and no scrollbar: phones swipe, and from md up two round 44px arrows scroll them (the end side is on the left in Arabic), each hidden at its end of the row, with the keyboard focus handed to the other arrow. The offers band only shows while there are offers.
- Category page: breadcrumbs, the brand and price filters (a sidebar from lg up, under a button on phones), sorting (featured and photos first, lowest price, highest price, name), the count and "show more". Product page: big picture, name, size, brand, unit, price with VAT, a quantity stepper, Add to cart, favorite, share, and similar products (same brand first).
- Product cards: white, picture, name, size, price, a heart, and a small round green "+" that becomes "− qty +".
- A full footer: departments, branches with phones, customer service (delivery, returns, privacy, contact, Help, photo credits), the social accounts, and the legal details: the company, the commercial registration, the VAT number and payment (cash or card). Every info page ends with the same legal details. The family approved the delivery, returns (within 3 days at most from the purchase, only with the invoice) and privacy pages, so none of them is marked as a draft.

## Quality bar
- Mobile first. Must look right from 360 px wide up to desktop.
- Accessibility: semantic HTML, visible focus, AA contrast, keyboard friendly, aria-live for cart changes.
- Lighthouse 90+ on mobile for Performance, Accessibility, Best Practices and SEO.
- SEO: Arabic title and description, Open Graph image, favicon, JSON-LD (a schema.org Organization with one GroceryStore per branch), and a title of its own for every page.
- Performance: the banner's storefront photo (only from 640px, phones do not show it) and the catalog are preloaded in `index.html`, and a tiny inline script there starts the product file of a category or product address before the JavaScript arrives. Rows far below use `content-visibility: auto`, and the loading placeholders have exactly the height of the real cards (no layout shift).

## Design style (modern-ui-style: 60-30-10, everything reacts, live background)
The site should feel alive: everything reacts to the pointer or a tap, and the background visibly moves on its own all the time. Motion you have to look for counts as "not moving": it must be easy to notice within 2 to 3 seconds.

Colors (60-30-10)
- The colors come from the store's logo (`photos/logo.png`, sampled). 60% canvas, white `#ffffff`: the page and large surfaces (cards and dialogs are white too, set apart by a border and a soft shadow). 30% main, the logo green `#048157`: structure and identity, so the header, hero, offers band, footer, waves, navigation, the tops of the branch cards, the chat header, card icon tiles and secondary buttons. 10% accent, red: only what must catch the eye, so Add to cart, Send order, Browse products, the chat button, active states (filter pill), badges and small highlights. 50-40-10 is fine where green carries more of the layout.
- Two reds: the exact logo red `#fb0000` only for the logo itself (the `logo-*` tokens, which never change in dark mode), and a slightly deeper `#e00000` for buttons, badges and text, because white text on the logo red is only 4.1:1. Green text on light backgrounds uses a deeper green, `main-ink` `#03704b` (6.1:1 on white).
- Why this palette: it is the store's own logo, so the site and the shop signs match. Green says fresh food, and red stands out for the few things that must be clicked.
- Grays made from the neutral (ink, muted, line, with a hint of the logo green) are allowed for text and borders and don't count as extra colors. Because red and green are the brand colors, no status or warning relies on color: it always has an icon and clear text, and red or green alone never carries meaning (for color-blind visitors). No other colors.
- Define the tokens once as Tailwind @theme tokens in `src/index.css`: canvas, main and accent, each with an on-color for text (`ink`, `on-main`, `on-accent`), plus dark-mode versions. Components use only the tokens, never raw hex, so the palette is swapped in one place. Never name a color token after a size word (base, xs, sm, md, lg, xl): `text-base` would become that color instead of the font size and can make text invisible.
- Dark mode keeps the split: a near-black with a hint of green (`#08130e`) for the 60%, a green that is lighter than the page but kept deep (`#0b5a3e`, so white text on it is 8:1 and the bands don't glare) for the 30%, the same red for the 10%. The logo always sits on a white plate, so it looks the same in both modes.
- All text meets WCAG AA (4.5:1 body text, 3:1 large text). White on the logo green is only 4.9:1, so text on green is always full white (never see-through white), and nothing that lightens the green (white glows, see-through white hovers) goes behind text. Red and green are almost equally light (1.03:1): red on a green band always gets a white ring, and highlights inside green bands (menu underline, keyboard focus, the bar under a title) are white.
- On a screenshot, red is the rarest of the three colors. If it is everywhere, it stops standing out.

Interaction: everything reacts
- Every button, link, tab, chip, icon button, input, card, menu item, info box and empty-state box reacts to hover and tap. Nothing on the page stays still under the cursor. Interactive elements also have visible press, keyboard-focus and (where relevant) disabled states.
- Buttons: hover lifts slightly with a deeper shadow and brighter color; press scales to about 0.96; red buttons get a shine sweep on hover; icon buttons get a round highlight and a small icon motion (the sun turns, the cart rocks, close turns, plus turns, send nudges forward).
- Tabs: the active sort has a sliding indicator (the red pill) that moves between items.
- Navigation: the page on screen is marked in the bottom bar (red, with a short bar above it), breadcrumbs show where a page sits, and links show an underline under the pointer.
- Inputs: focus ring and border animate in; icons inside respond on focus; a clear button appears when the search bar or the chat's question box has text (the order form's short fields don't get one).
- Clickable cards (products, category tiles): lift, the picture zooms slightly, hand cursor.
- Products without a photo show a light grey drawing of what their name says (see `placeholderArt.json`) on a neutral tile, never a green picture that could pass for a photo.
- Non-clickable cards and boxes (highlights, offers, branch cards, chat messages, the tour card, empty states, the error message): they still move on hover, with a small lift and tilt and a glow, and their icon animates (bounce, wiggle or spin), but they keep the normal cursor and no underline, so they don't look like links.
- Feedback for actions: badges pop, numbers roll when they change, small confirmations slide in.
- Touch: the same reactions show on tap (`tapReaction.js` for cards), and tap targets are at least 44 px.

Motion
- Interactions take 150 to 400 ms: ease-out when entering, ease-in when leaving.
- Entrance: sections and cards fade and rise in as they scroll into view (IntersectionObserver), with a small stagger in lists. Smooth dialog, side panel and chat transitions, and a skeleton (a softly pulsing box) while photos load.
- Never block input and never cause layout shift (elements keep the same size before and after the web font loads).
- Respect prefers-reduced-motion: no movement, instant state changes. When motion seems missing on Ahmed's own computer, first check Windows Settings > Accessibility > Visual effects > Animation effects, because turning it off triggers reduced motion.
- Prefer CSS and IntersectionObserver. If a library is really needed, only `motion` (Motion for React).

Live background (always moving, in the banner)
- The catalog stays clean and light: the moving background is the home page's banner (and the waves at the edges of the green bands); the shop's pages have no circles behind them. The error message and the photo credits page keep the floating circles (`PageBackdrop.jsx`).
- It moves on its own all the time, without scrolling or touching, and the motion is obvious within 2 to 3 seconds.
- Waves at the edges of the green bands: 2 or 3 layered waves in green and a lighter green, each sliding sideways at its own speed in seamless loops (6 to 12 s), with a gentle up-and-down swell.
- Circles: 4 soft red glows and dark green shades of different sizes in the banner, each floating on its own path (8 to 12 s per loop), some slowly growing and shrinking.
- Animate only transform and opacity, with pre-blurred radial gradients and wide SVG waves (no animated blur or box-shadow), so it stays smooth on phones. Pause it while the tab is hidden, and turn it off with prefers-reduced-motion.
- Text on top of it stays AA at every point of the animation (even with every circle behind it at once).

Graphics
- A hero with depth: soft glows (a red glow and a dark green shade, which never make the green lighter) and a faint eight-pointed star pattern in a darker green.
- One consistent outline icon set (`src/components/Icons.jsx`), tinted green, with red for the active item. The store's mark (`LogoMark.jsx`, redrawn from the logo) appears next to the store name in the header, and the full logo in the footer, both on a white plate. No emoji.
- Consistent rounded corners, soft layered shadows, generous spacing, and waves between the green bands.
- Shapes and illustrations as inline SVG and CSS, so they stay sharp and light.

Checks before finishing (any design change)
- Screenshots at 360 px and 1280 px, in light and dark mode: the home, a category, a product and the cart pages, the chat open and one tour step (`e2e/screenshots.spec.js`). Is the 60-30-10 split visible, and is red rare and on the right things?
- Every kind of element reacts on hover and tap, including non-clickable cards and empty states; the waves and circles visibly move within 3 seconds, and stop with reduced motion.
- AA contrast for every visible text, including dialogs, the categories panel, the chat and the tour, in both themes; Lighthouse mobile stays 90+ (or no worse than before); no layout shift.
- State the palette in two lines with hex values and why it fits the site.

## How to work (keep token use low)
- Do only the step Ahmed asks for. Do not start the next step.
- Make small, focused changes. Do not rewrite files that do not need it.
- The first time you use a new React or Tailwind idea, explain it in one or two plain sentences.
- Before finishing a step, follow "Checks and Git" below and fix any errors.

## Things that need Ahmed
- Never stop or wait for me. When something needs my input (store details, real content, photos, a decision or a confirmation), use a placeholder and keep going.
- Tag every placeholder in code and data with NEEDS-AHMED instead of TODO. On the page, never show "TODO": show a neutral "قريبًا" / "Coming soon" or hide the element. Never invent phone numbers: keep the call and WhatsApp buttons hidden or disabled until a real number is added.
- Keep one list of everything you need from me in NEEDS_FROM_AHMED.md, grouped into store details, content and photos, and decisions, with where each item goes. Update it every step.
- Don't list "what you must do yourself" after each step. Give me the full NEEDS_FROM_AHMED.md list only after Step 8, as everything needed to finish version 1.

## Checks and Git (after every step)
- I keep `npm run dev` running in my own terminal on port 5173. Never stop it or start another dev server.
- Run lint, format:check and build (and `npm test` once unit tests exist).
- Run `npm run check`: Playwright (Chromium) tests against `vite preview` on port 4173. Load the site in Arabic and English at 360 px and 1280 px wide, fail on console errors or sideways scrolling, and test the step's new features. Save two screenshots (Arabic at 360 px, English at 1280 px) to `screenshots/` (git-ignored) and look at them yourself.
- Add or update Playwright tests for each new feature.
- When everything passes, commit with a clear message and push (`git add -A`, `git commit`, `git push`).
- End with: what changed (5 lines max) and what the checks covered.

## Build plan
1. Setup: Vite + React + Tailwind, ESLint and Prettier, folders (`components`, `sections`, `data`, `i18n`, `lib`, `assets`), font, RTL base layout, `store.json` with NEEDS-AHMED placeholders.
2. Language system: AR/EN context, header toggle, `lang`/`dir` switch, saved choice. Header with logo and navigation, plus footer.
3. Home and store info: hero, short "why shop with us" highlights, opening hours, Google Maps embed, call and WhatsApp buttons.
4. Products: category filter, search that ignores Arabic letter variants (أ إ آ to ا, ة to ه, ى to ي) and diacritics, product cards, product details dialog.
5. Offers: offer cards from `offers.json` with valid-until dates, expired offers hidden.
6. Cart and WhatsApp order: cart drawer, quantities, order form, message builder, wa.me link, Vitest tests for the cart and the message.
7. Polish: dark mode, subtle animations, accessibility pass, image optimization, empty and error states.
8. SEO and launch: meta tags, Open Graph image, favicon, JSON-LD, GitHub Actions deploy to GitHub Pages, README with screenshots and the live link.
9. Real content: replace every NEEDS-AHMED placeholder with the owner's details, photos, products and offers, then run a final Lighthouse check.
10. Online supermarket (done in three phases): store structure (pages, header search, branch choice, bottom bar, tour behind Help), home and products (banner, rows, filters and sorting, product page, favorites, reorder, placeholders), and cart, footer and policies.
