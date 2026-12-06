# What the site still needs

Everything else is on the site. Until an item below is filled in, the site hides it or says "قريبًا / Coming soon". Nothing made up ever appears.

**Who:** **Family** = the store owners have it or decide it. **Ahmed** = Ahmed (with Claude) does it. Ahmed puts every Family answer into the files.

## Photos and logo

- **Photo of the Kilo 14 branch** (Family): the storefront with its sign, taken by the family. Put the original in `photos/kilo-14/`, add it to the list in `scripts/make-photos.js`, run `npm run images`, then set the branch's `photo` in `src/data/store.json`. Its card says "صورة الفرع: قريبًا" until then.
- **Photo of the Al Hamdaniyah branch** (Family): the same, in `photos/al-hamdaniyah/`.
- **Photo of the Al Harazat branch** (Family): the storefront of أسواق بيارق التوفيق التجارية, the same way, in `photos/al-harazat/`.
- **Original logo file** (Family) → `photos/logo.png`. The logo on the site is the real one, but from a small, blurry copy. The original from whoever designed it is best as SVG, PDF or AI, otherwise a PNG at least 2000 px wide. Then run `npm run images`.

## Product photos

- **Photos of the 15 featured products without one** (Ahmed) → `photos/featured/`: Ahmed photographs them in the store. Since the branch data of 29 Nov the featured list is: لبن المراعي طازج كامل الدسم 1 لتر (1032407), حليب نيدو بودرة 1800 جم (1030021), بيض خيرات الطائف مغلف طبق 30 حبة (0032317, new), رز ابو كاس مزة بسمتي 5 كيلو (1090253), سكر الاسرة خشن 5 كجم (1090011), زيت ذرة عافية 3 (0040876), دجاج الوطنية مبرد 1000 جم (1051230), اندومي دجاج بلدي كرتون صغير (1080021, new), شاي ربيع إكسبرس 25 خيط (1090535), اصيلة قهوة عربية زعفرات 30 جم (1091034, new), تمر سكري القصيم فاخر 250 جم (1083146, new), مياة نوفا كبير 1.5 لتر (1040016), بيبسي بلاستيك وسط 1 لتر (1040294), صابون تايد اخضر 1.5 كيلو (1010246) and مناديل فاين وجه فلافي (1014024). Only Almarai milk 2.85 L, the Puck jar and Lusine toast have a photo, and Al Mahamid sells none of those three. The four featured products that no branch has any more (Ghitha Al Baraka eggs, Indomie chicken 75 g, Al Mursal Arabic coffee, Anisa Sukkari dates) are replaced by the new ones above. The folder is not committed, so the phone originals (with their location data) stay on your computer. Each is then matched to its product, cut out on white, made a 400 × 400 WebP under 40 KB with all metadata removed, and credited as "Bayariq Al Khair (own photo)". Until then they show the drawing of what they are.
- **The next stock reports as Excel, with barcodes** (Family): the 29 Nov stock reports came as PDF, whose Arabic text had to be rebuilt from the font. Next time, the same report "قائمة المخزون" for each branch exported as Excel (with a barcode column if the POS has one). The names come out readable, and photos can be matched by exact barcode first.
- **27 photos no longer match a product** (Ahmed, nothing to do now): 26 are of products no branch has in stock, and 1 id now belongs to another product. Their files stay in `public/images/products/` and show again if the product comes back.
- **Permission from Rabea Tea and Abu Kass** (Family, only if the store photos don't work out): their own photos of شاي ربيع إكسبرس (25 خيط, id 1090535, [page](https://rabea.com/product/rabea-express-tea/)) and رز ابو كاس مزة 5 كيلو (id 1090253, [page](https://www.abukass.com/en/product/20237/abu-kass-mazza)) are all rights reserved. No usable open photo of these exact products exists (see `photo-check.md`, "The last search").
- **Permission from other suppliers** (Family): Almarai, Puck, Tide (P&G) and Fine forbid using their website photos without written permission, so none are used. Two Almarai packshots that someone had uploaded to Open Food Facts were taken out too.

## Control panel (Supabase)

The five setup steps are done (checked on 5 Dec 2026: migrations, sign-up off, products and prices equal to `data/product-sync.json`, one owner, the Actions variables). Still open, each explained in `docs/admin-setup.md`:

- **Apply the Stage D migration** (Ahmed, terminal; needs your Supabase login and the database password, so only you can run it): `npx.cmd supabase db push --remote`, answer `Y` (`docs/admin-setup.md` step 2). It adds `save_offer`, `delete_offer` and `set_featured_products` (the Offers and Featured products screens), takes the direct write rights on those three tables away, and makes `get_public_settings` give each product with its category. Until then **Save** on those two screens says "Something went wrong", and the shop keeps its default featured products and shows no offers. The site itself keeps working either way.
- **Apply the offer-pictures migration** (Ahmed, terminal, same command as above): `npx.cmd supabase db push --remote`, answer `Y`. It applies `20261205170000_offer_images.sql` (the public bucket `offer-images`: anyone may look at the pictures, only owners and managers may upload, only into their own branch's folder, only WebP or JPEG, at most 2 MB) and makes `save_offer` check a picture's path. Until then choosing a picture in the Offers screen says it could not be saved, and everything else works.
- **Password reset links** (Ahmed, dashboard): Authentication → URL Configuration: Site URL and the two Redirect URLs from `docs/admin-setup.md` step 6, so "forgot password" leads back to the panel.
- **Branch managers** (Family → Ahmed, dashboard): for each branch, the manager's email and name. Until the users screen (Stage F), Ahmed adds them in the dashboard with the SQL line in `docs/admin-setup.md` step 7.
- **Approve the privacy page's new parts** (Family): the sections "طلبك" and "موقعك" on `#/privacy` say what is saved with an order (name, mobile, district, notes, payment, location link), why, who sees it, and that it is deleted after 12 months. They show a draft note until approved; then remove `"draft": true` from those two sections in `src/i18n/ar.json` and `en.json` (or tell Claude).
- **After every `npm run products`** (Ahmed, terminal): `npm.cmd run sync-products`, then commit `data/product-sync.json` (or ask Claude to); the build stops until then.

## Store details

- **The company's English name** (Family): exactly as on the commercial registration, if it has one → `company_en` in `src/data/store.json`. The English footer shows "Bayariq Al Tawfiq Trading Company" for now, a translation of شركة بيارق التوفيق التجارية.

## Content

- **Social media accounts** (Family) → `social` in `src/data/store.json`: which networks and their links. The footer and the chat helper say "coming soon" until then.
- **Current offers** (Family → Ahmed): the family tell Ahmed (or a branch manager) which products are on offer and for which days, and it is entered in the panel's **Offers** screen. `src/data/offers.json` stays empty: it only matters when the database does not answer. The offers section and the chat helper say "coming soon" until there is a running offer.

## Products to check

- **The 207 hidden products in `price-check.md`, part 2** (Family): the price checks on the branch data of 29 Nov hide them until the family has looked: the same name at clearly different prices in one branch, a price three times higher in one branch than in another, and very high prices. For each one: the right price (corrected in the POS, then in the next export), or "the price is right", and Ahmed adds the id to `data/checked-prices.json`.
- **The 200 items of the old "للمراجعة" sheet** (Family): still hidden by id (`data/hidden-products.json`, 133 of them are in the new data), until the family has reviewed them.
- **The 265 carton counts at the top of `price-check.md`** (Family; 89 important, 176 optional: the important ones are the whole-pack prices and the prices that lean to one piece, and the optional ones are small packs where keeping the count is the safe default): POS names with a count before the size where the rule keeps the count for now: 262 small packs (5 or fewer, like "لبنة المراعي فاخر 3 \* 180 جم" at 13.50) whose price does not tell whether it is for one piece or the whole pack, and 3 whose price looks like the whole pack (the one with a count of 12 or more, "لوزين كب كيك فانيلا 18 \* 30 جم", is pickup only until then). For each one, the answer; Ahmed adds the id to "onePiece" or "wholePack" in `data/checked-carton-counts.json` and runs `npm run products`. Until then they show the POS name.
- **Pickup only: the borderline cartons and packs** (Family): 72 products say "استلام من الفرع فقط" and are never delivered (POS unit كرتون, شدة or بالة, or a name with the word كرتون). Not sure about: cheap packs that may be one shop pack (شوك بلاستيك ايكو باك 20 \* 50 at 2 SAR 0038978, علب السوشي شد 50 1021842 and 1021840, علاقات ميلانو 6 حبة 0047187, علب جاسكو 20 \* 100 0052635, اقراص قطنية 100 قرص 1015315, اكياس نفايات 8 جالون 5 رولات 1021713), the store's printed bags at 8.85 SAR (0042276, 0042277), the diaper boxes (1015475, 1015477), the 3 kg date cartons (0040710, 1100370, 0025649, 0035027), and "تيب تربيط ... 1 كرتون \*192" at 5.04 SAR (0049545), priced per roll. Names with a leading count of 12 or more are not marked by that alone: nearly all are priced per piece ("بيبسي علب 24 \* 320 مل" at 2.50); only one whose price looks like the whole carton is (see the carton counts above). Corrections go into `data/pickup-only.json` ("add" or "remove", by POS code); then `npm run products`.
- **The name of 1082935** (Family): "اندومي مقلية جامبو 80 حبة" at 1.50 SAR is one pack, so it is probably 80 جم. Fixed in the POS, it could become the featured Indomie (now the cup 1080100, which Al Hamdaniyah does not have).
- **The 310 products in "منتجات متنوعة"** (Ahmed): products that no rule could place in a category. Better words in `data/category-rules.json` move them; run `npm run products` afterwards.
- **`attara-moves.md`** (Ahmed): the 235 products on the site moved into "عطارة: بهارات ومكسرات وأعشاب". To undo one, delete its id from `data/attara-moves.json` and run `npm run products`.

- **Apply the Stage E migration and sync the products** (Ahmed, terminal; needs your Supabase login and the database password): 1) `npx.cmd supabase db push --remote`, answer `Y`; 2) `npm.cmd run sync-products`; 3) commit and push `data/product-sync.json` (`git add data/product-sync.json`, `git commit`, `git push`). Until step 3 the deploy is red on purpose and the live site stays on the last good version. Then owners can use the Products screen (hide or show, and the price review of about 430 products, 168 prices and 265 carton counts).

- **Apply the carton "one piece" migration and sync again** (Ahmed, terminal): 1) `npx.cmd supabase db push --remote`, answer `Y` (`20261206100000_carton_one_piece.sql`); 2) `npm.cmd run sync-products`; 3) commit and push `data/product-sync.json`. Same order as before; the deploy stays red until step 3.

## Later

- **Delivery from Al Harazat** (Family, then Ahmed): the branch is pickup only for now, and the site says delivery from it is coming soon. When it starts, Ahmed sets `"delivers": true` for `al-harazat` in `src/data/store.json`. The branch dialog, the cart, the delivery page and the chat follow on their own.
