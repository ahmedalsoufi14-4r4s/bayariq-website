# What the site still needs

Only what is still open. Until an item is filled in, the site hides it or says "قريبًا / Coming soon". Nothing made up ever appears. Done and checked on 20 Dec 2026: all migrations are applied, the Edge Functions are deployed, the product data matches the database, the custom email sender (Gmail) and the Arabic invite and reset-password templates are set up.

**Who:** **Family** = the store owners have it or decide it. **Ahmed** = Ahmed (with Claude) does it. Ahmed puts every Family answer into the files.

## Blocks the API

- **DataSpace API access** (supervisor, then Ahmed): the docs, the base URL, a read-only key and one sample answer of the items endpoint. The questions to ask and the steps for that day are in `docs/dataspace-api.md`. The URL and key go after the `=` of `DATASPACE_API_BASE_URL` and `DATASPACE_API_KEY` in `.env.secret` (never in a chat), the sample in `.dataspace/samples/`; then `npm.cmd run api-check` and read `.dataspace/api-check-report.md`. Nothing switches until you approve the report.

## Needs the family

**People and the control panel**

- **Redirect URLs for the drivers' screen** (Ahmed, dashboard; this cannot be confirmed from the files): Authentication → URL Configuration → Redirect URLs → add `https://ahmedalsoufi14-4r4s.github.io/bayariq-website/driver.html` and `http://localhost:5173/bayariq-website/driver.html`. Without them a driver's invite and "forgot password" open the panel instead. Then invite one driver and send a test delivery order (`docs/admin-setup.md`, "Delivery drivers").
- **Branch managers** (Family → owner): for each branch, the manager's name and email. An owner invites them in the panel's **الفريق** screen, then sends them `docs/manager-guide/manager-guide-ar.pdf`.
- **Delivery drivers** (Family → owner): for each branch that delivers, the driver's name and email (one per branch). An owner invites them in **الفريق** as **مندوب توصيل**; they add `driver.html` to their phone's home screen.
- **Approve the privacy page's new parts** (Family): the sections "طلبك" and "موقعك" on `#/privacy` (what is saved with an order, who sees it, the tracking link, «طلباتي», deletion after 12 months). They show a draft note until approved; then remove `"draft": true` from those two sections in `src/i18n/ar.json` and `en.json` (or tell Claude).

**Store details and content**

- **Photos of three branches** (Family): the storefront with its sign, for Kilo 14 (`photos/kilo-14/`), Al Hamdaniyah (`photos/al-hamdaniyah/`) and Al Harazat (`photos/al-harazat/`, the sign of أسواق بيارق التوفيق التجارية). Add each to the list in `scripts/make-photos.js`, run `npm run images`, then set the branch's `photo` in `src/data/store.json`. The card says "صورة الفرع: قريبًا" until then.
- **Original logo file** (Family) → `photos/logo.png`: SVG, PDF or AI from whoever designed it, otherwise a PNG at least 2000 px wide (the site's copy is small and blurry). Then run `npm run images`.
- **The company's English name** (Family): exactly as on the commercial registration, if it has one → `company_en` in `src/data/store.json`. The English footer shows "Bayariq Al Tawfiq Trading Company" for now.
- **Social media accounts** (Family) → `social` in `src/data/store.json`: which networks and their links. The footer and the chat helper say "coming soon" until then.
- **Current offers** (Family → Ahmed or a branch manager): which products are on offer and for which days, entered in the panel's **Offers** screen. The offers section and the chat helper say "coming soon" until one is running.

**Products and photos**

- **The next stock reports as Excel, with barcodes** (Family): the same report "قائمة المخزون" for each branch, exported as Excel (with a barcode column if the POS has one). Names come out readable and photos can be matched by exact barcode. The DataSpace API would replace this.
- **Photos of the 15 featured products without one** (Ahmed photographs them in the store) → `photos/featured/`: لبن المراعي طازج كامل الدسم 1 لتر (1032407), حليب نيدو بودرة 1800 جم (1030021), بيض خيرات الطائف مغلف طبق 30 حبة (0032317), رز ابو كاس مزة بسمتي 5 كيلو (1090253), سكر الاسرة خشن 5 كجم (1090011), زيت ذرة عافية 3 (0040876), دجاج الوطنية مبرد 1000 جم (1051230), اندومي دجاج بلدي كرتون صغير (1080021), شاي ربيع إكسبرس 25 خيط (1090535), اصيلة قهوة عربية زعفرات 30 جم (1091034), تمر سكري القصيم فاخر 250 جم (1083146), مياة نوفا كبير 1.5 لتر (1040016), بيبسي بلاستيك وسط 1 لتر (1040294), صابون تايد اخضر 1.5 كيلو (1010246) and مناديل فاين وجه فلافي (1014024). The folder is not committed, so the phone originals (with their location data) stay on your computer. Each is matched to its product, cut out on white, made a 400 × 400 WebP under 40 KB with all metadata removed, and credited as "Bayariq Al Khair (own photo)". Until then they show the drawing of what they are.
- **Permission from suppliers** (Family, only if the store photos don't work out): Rabea Tea (شاي ربيع إكسبرس, 1090535, [page](https://rabea.com/product/rabea-express-tea/)) and Abu Kass (رز ابو كاس مزة 5 كيلو, 1090253, [page](https://www.abukass.com/en/product/20237/abu-kass-mazza)); Almarai, Puck, Tide (P&G) and Fine also forbid using their website photos without written permission, so none are used.
- **The 207 hidden products in `price-check.md`, part 2** (Family): the same name at clearly different prices in one branch, a price three times higher in one branch than in another, and very high prices. For each: the right price (corrected in the POS, then in the next export), or "the price is right", and Ahmed adds the id to `data/checked-prices.json`.
- **The 200 items of the old "للمراجعة" sheet** (Family): still hidden by id (`data/hidden-products.json`) until the family has reviewed them.
- **The 265 carton counts** (Family, in the panel's **المنتجات → مراجعة الأسعار**; 89 important, 176 optional): none is hidden while it waits. The 86 important ones whose price leans to one piece show the one-piece name now (the family confirms "للحبة", or "للكرتون كله" puts the count back); the 3 whose price looks like the whole pack keep the count; the 176 optional small packs keep the POS name with the count.
- **Pickup only: the borderline cartons and packs** (Family): 72 products say "استلام من الفرع فقط". Not sure about: cheap packs that may be one shop pack (0038978, 1021842, 1021840, 0047187, 0052635, 1015315, 1021713), the store's printed bags at 8.85 SAR (0042276, 0042277), the diaper boxes (1015475, 1015477), the 3 kg date cartons (0040710, 1100370, 0025649, 0035027) and "تيب تربيط ... 1 كرتون \*192" at 5.04 SAR (0049545), priced per roll. Corrections go into `data/pickup-only.json` ("add" or "remove", by POS code); then `npm run products`.
- **The name of 1082935** (Family): "اندومي مقلية جامبو 80 حبة" at 1.50 SAR is one pack, so probably 80 جم. Fixed in the POS, it could become the featured Indomie.

## Nice to have

- **Delivery from Al Harazat** (Family, then Ahmed): pickup only for now. When it starts, Ahmed sets `"delivers": true` for `al-harazat` in `src/data/store.json`; the dialog, cart, delivery page and chat follow on their own.
- **The 310 products in "منتجات متنوعة"** (Ahmed): no rule could place them in a category. Better words in `data/category-rules.json` move them; then `npm run products` and `npm run sync-products`.
- **`attara-moves.md`** (Ahmed): the 235 products moved into "عطارة". To undo one, delete its id from `data/attara-moves.json` and run `npm run products`.
