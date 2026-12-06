# Prices to check (branch data of 29 Nov 2026)

All prices are from the branch files in `data-source/branches/` and already include 15% VAT.

## 1. Carton counts to decide: 265 products (89 important, 176 optional)

The POS often puts the carton count before the size: "بيبسي علب 24 * 320 مل" at 2.50 SAR is one can from a carton of 24. The rule in `scripts/sources/stock-report/cartonCounts.js` dropped the count from 10588 names and kept it in 769 (cartons and packs that are pickup only stay as they were).

The rule could not decide these by itself. Either the price looks like the whole pack (at least 10 times the usual price of products of that size in the category; with a count of 12 or more the product is pickup only until the family answers), or it is a small pack (5 or fewer) whose price does not tell. For each one: is the price for one piece, or for the whole pack? Ahmed adds the id to "onePiece" or "wholePack" in `data/checked-carton-counts.json` and runs `npm run products`.

### Important: 89

The price looks like the whole pack, or leans to one piece while the POS name shows the count. They stay on the site while they wait: the ones that lean to one piece show the one-piece name now (the "one piece" column), the whole-pack ones keep the count (pickup only with 12 or more). An owner confirms in the control panel (Products, then Price review): one piece or the whole pack. "Whole pack" puts the count back; "one piece" also lifts "pickup only" when only the kept count caused it.

| Id | Name in the POS | Price in each branch (SAR) | Why it is asked | If the price is for one piece, the site shows | If it is for the whole pack | Usual price for that size |
| --- | --- | --- | --- | --- | --- | --- |
| 1090306 | ارز اسماء مزة هندي 4 \* 10 كجم | كيلو 14 52، الحمدانية 52 | the price leans to one piece, but the name shows the count | "ارز اسماء مزة هندي 10 كجم": 0.52 SAR per 100 g | pack of 4: 0.13 SAR per 100 g | 0.34 SAR per 100 g |
| 1090320 | ارز الاهرام 4 \* 5 كجم | كيلو 14 29، الحرازات 32 | the price leans to one piece, but the name shows the count | "ارز الاهرام 5 كجم": 0.58 SAR per 100 g | pack of 4: 0.14 SAR per 100 g | 0.35 SAR per 100 g |
| 1090403 | أرز الشعلان تايلندي سورتكس 4 \* 10 كجم | الحمدانية 49 | the price leans to one piece, but the name shows the count | "أرز الشعلان تايلندي سورتكس 10 كجم": 0.49 SAR per 100 g | pack of 4: 0.12 SAR per 100 g | 0.34 SAR per 100 g |
| 1090450 | ارز بسمتي ابيض طويل الفخامة 4\*5 كيلو | المحاميد 34، كيلو 14 35، الحمدانية 35، الحرازات 33 | the price leans to one piece, but the name shows the count | "ارز بسمتي ابيض طويل الفخامة 5 كيلو": 0.66 SAR per 100 g | pack of 4: 0.17 SAR per 100 g | 0.35 SAR per 100 g |
| 0049163 | ارز بسمتي ابيض فايف ستار 4\*5 كجم | المحاميد 32.5، كيلو 14 32 | the price leans to one piece, but the name shows the count | "ارز بسمتي ابيض فايف ستار 5 كجم": 0.64 SAR per 100 g | pack of 4: 0.16 SAR per 100 g | 0.35 SAR per 100 g |
| 1090280 | ارز بوندي بسمتي هندي 4 \* 10 كجم | كيلو 14 55، الحمدانية 55 | the price leans to one piece, but the name shows the count | "ارز بوندي بسمتي هندي 10 كجم": 0.55 SAR per 100 g | pack of 4: 0.14 SAR per 100 g | 0.34 SAR per 100 g |
| 0049346 | ارز روتانة متوسط الحبة 4\*4.5 كجم | المحاميد 25، كيلو 14 26، الحرازات 25.5 | the price leans to one piece, but the name shows the count | "ارز روتانة متوسط الحبة 4.5 كجم": 0.56 SAR per 100 g | pack of 4: 0.14 SAR per 100 g | 0.36 SAR per 100 g |
| 0052394 | ارز قولدن فود بسمتي كريمي 4\*10 كجم | كيلو 14 64.5 | the price leans to one piece, but the name shows the count | "ارز قولدن فود بسمتي كريمي 10 كجم": 0.65 SAR per 100 g | pack of 4: 0.16 SAR per 100 g | 0.34 SAR per 100 g |
| 1090293 | ارز مصري كامولينو ( حافل ) 4 \* 5 كجم | كيلو 14 32 | the price leans to one piece, but the name shows the count | "ارز مصري كامولينو ( حافل ) 5 كجم": 0.64 SAR per 100 g | pack of 4: 0.16 SAR per 100 g | 0.35 SAR per 100 g |
| 0049509 | اريال سائل باور جالون 4 \* 1.8 لتر | المحاميد 22.5 | the price leans to one piece, but the name shows the count | "اريال سائل باور جالون 1.8 لتر": 1.25 SAR per 100 ml | pack of 4: 0.31 SAR per 100 ml | 0.83 SAR per 100 ml |
| 1050081 | انصاف صدور دجاج سيارا مجمد 4 \* 2.5 كجم | كيلو 14 72 | the price leans to one piece, but the name shows the count | "انصاف صدور دجاج سيارا مجمد 2.5 كجم": 2.88 SAR per 100 g | pack of 4: 0.72 SAR per 100 g | 1.89 SAR per 100 g |
| 0047540 | اومو اوتوميتيك اكتيف 3 \* 4.5 كجم | الحرازات 46 | the price leans to one piece, but the name shows the count | "اومو اوتوميتيك اكتيف 4.5 كجم": 1.02 SAR per 100 g | pack of 3: 0.34 SAR per 100 g | 0.72 SAR per 100 g |
| 0052450 | بحر جل ماتيك المطور اللافندر باشن منوع 4 \* 3 لتر | الحرازات 38 | the price leans to one piece, but the name shows the count | "بحر جل ماتيك المطور اللافندر باشن منوع 3 لتر": 1.27 SAR per 100 ml | pack of 4: 0.32 SAR per 100 ml | 0.67 SAR per 100 ml |
| 1010792 | بريل مكعبات لغسالات الاتوماتيكية 6 \* 42 حبة | الحرازات 70 | the price looks like the whole pack | "بريل مكعبات لغسالات الاتوماتيكية 42 حبة": 1.67 SAR per piece | pack of 6: 0.28 SAR per piece | 0.11 SAR per piece |
| 5510626 | بطارية توشيبا قلم 2 \* 12 حبة المطور | كيلو 14 7، الحمدانية 7 | the price leans to one piece, but the name shows the count | "بطارية توشيبا قلم 12 حبة المطور": 0.58 SAR per piece | pack of 2: 0.29 SAR per piece | 0.57 SAR per piece |
| 1011302 | بيبي جوي جامبو رقم 3 وسط 3 \* 52 حفاظة | المحاميد 61، كيلو 14 61، الحمدانية 66.5، الحرازات 61 | the price leans to one piece, but the name shows the count | "بيبي جوي جامبو رقم 3 وسط 52 حفاظة": 1.17 SAR per piece | pack of 3: 0.39 SAR per piece | 0.73 SAR per piece |
| 1011285 | بيبي جوي حديث الولادة شنطة رقم (1) شد 3\*84 حبة | كيلو 14 74، الحرازات 74 | the price leans to one piece, but the name shows the count | "بيبي جوي حديث الولادة شنطة رقم (1) شد 84 حبة": 0.88 SAR per piece | pack of 3: 0.29 SAR per piece | 0.67 SAR per piece |
| 1011252 | بيبي جوي شنطة رقم ( 2 ) 3 \* 68 حبة | المحاميد 61، كيلو 14 61، الحمدانية 64.5، الحرازات 63.25 | the price leans to one piece, but the name shows the count | "بيبي جوي شنطة رقم ( 2 ) 68 حبة": 0.90 SAR per piece | pack of 3: 0.30 SAR per piece | 0.67 SAR per piece |
| 1011251 | بيبي جوي شنطة رقم 1 ليلة 3 \* 68 حفاظة | كيلو 14 61 | the price leans to one piece, but the name shows the count | "بيبي جوي شنطة رقم 1 ليلة 68 حفاظة": 0.90 SAR per piece | pack of 3: 0.30 SAR per piece | 0.67 SAR per piece |
| 1011288 | بيبي جوي شنطة كبير رقم (4) 3\*60 حبة | المحاميد 82، كيلو 14 75، الحمدانية 79، الحرازات 74.5 | the price leans to one piece, but the name shows the count | "بيبي جوي شنطة كبير رقم (4) 60 حبة": 1.24 SAR per piece | pack of 3: 0.41 SAR per piece | 0.73 SAR per piece |
| 1011287 | بيبي جوي شنطةكبير رقم ( 3 ) 3 \* 68 حبة | المحاميد 82.5، كيلو 14 74.5، الحمدانية 79، الحرازات 74.5 | the price leans to one piece, but the name shows the count | "بيبي جوي شنطةكبير رقم ( 3 ) 68 حبة": 1.10 SAR per piece | pack of 3: 0.37 SAR per piece | 0.67 SAR per piece |
| 1011286 | بيبي جوي صغير رقم ( 2 ) شد 3 \* 84 حفاظة | كيلو 14 74.5، الحرازات 74.5 | the price leans to one piece, but the name shows the count | "بيبي جوي صغير رقم ( 2 ) شد 84 حفاظة": 0.89 SAR per piece | pack of 3: 0.30 SAR per piece | 0.67 SAR per piece |
| 0046709 | تمر مطحون 3 \* 5 كجم | كيلو 14 33.55 | the price leans to one piece, but the name shows the count | "تمر مطحون 5 كجم": 0.67 SAR per 100 g | pack of 3: 0.22 SAR per 100 g | 0.40 SAR per 100 g |
| 1011242 | تيمو كبير رقم ( 4 ) 4 \* 32 حفاظة | كيلو 14 24، الحمدانية 24.5، الحرازات 24 | the price leans to one piece, but the name shows the count | "تيمو كبير رقم ( 4 ) 32 حفاظة": 0.75 SAR per piece | pack of 4: 0.19 SAR per piece | 0.42 SAR per piece |
| 1015882 | تيمو كبير رقم ( 6 ) 4 \* 24 حفاظة | المحاميد 24، كيلو 14 24، الحرازات 24 | the price leans to one piece, but the name shows the count | "تيمو كبير رقم ( 6 ) 24 حفاظة": 1.00 SAR per piece | pack of 4: 0.25 SAR per piece | 0.53 SAR per piece |
| 1011241 | تيمو وسط رقم ( 3 ) 4 \* 34 حفاظة | كيلو 14 24، الحرازات 24 | the price leans to one piece, but the name shows the count | "تيمو وسط رقم ( 3 ) 34 حفاظة": 0.71 SAR per piece | pack of 4: 0.18 SAR per piece | 0.42 SAR per piece |
| 1030512 | جبنة مبشور موزريلا بوك 4 \* 900 جم | كيلو 14 41، الحمدانية 36.5 | the price leans to one piece, but the name shows the count | "جبنة مبشور موزريلا بوك 900 جم": 4.06 SAR per 100 g | pack of 4: 1.01 SAR per 100 g | 2.67 SAR per 100 g |
| 0046997 | جبنة موزريلا برايد مبشورة مكس 4 \* 900 جم | كيلو 14 37 | the price leans to one piece, but the name shows the count | "جبنة موزريلا برايد مبشورة مكس 900 جم": 4.11 SAR per 100 g | pack of 4: 1.03 SAR per 100 g | 2.67 SAR per 100 g |
| 1030636 | جبنة موزريلا مبشورة بريزيدن 4\*900 جرام | كيلو 14 44 | the price leans to one piece, but the name shows the count | "جبنة موزريلا مبشورة بريزيدن 900 جرام": 4.89 SAR per 100 g | pack of 4: 1.22 SAR per 100 g | 2.67 SAR per 100 g |
| 1032697 | جبنه موزريلا مبشور داري 4 \* 900 جم المنجم | كيلو 14 37.5، الحمدانية 35 | the price leans to one piece, but the name shows the count | "جبنه موزريلا مبشور داري 900 جم المنجم": 3.89 SAR per 100 g | pack of 4: 0.97 SAR per 100 g | 2.50 SAR per 100 g |
| 1015710 | جل سائل اورجنال اوكسي 4 \* 2.5 لتر | المحاميد 26.5 | the price leans to one piece, but the name shows the count | "جل سائل اورجنال اوكسي 2.5 لتر": 1.06 SAR per 100 ml | pack of 4: 0.27 SAR per 100 ml | 0.67 SAR per 100 ml |
| 1015423 | حفاضات سيتي بيبي رقم 6 كبير جدا جدا 5\*40 حفاضة | المحاميد 30، كيلو 14 26.95 | the price leans to one piece, but the name shows the count | "حفاضات سيتي بيبي رقم 6 كبير جدا جدا 40 حفاضة": 0.67 SAR per piece | pack of 5: 0.13 SAR per piece | 0.42 SAR per piece |
| 1013608 | حفاضات فاين بيبي مزدوج رقم 4 كبير 2 \* 62 حفاضة | الحرازات 59 | the price leans to one piece, but the name shows the count | "حفاضات فاين بيبي مزدوج رقم 4 كبير 62 حفاضة": 0.95 SAR per piece | pack of 2: 0.48 SAR per piece | 0.73 SAR per piece |
| 0046808 | حلاوه طحينية شعر فاخرة الاشول 4 \* 1.5ك | كيلو 14 28 | the price leans to one piece, but the name shows the count | "حلاوه طحينية شعر فاخرة الاشول 1.5ك": 1.87 SAR per 100 g | pack of 4: 0.47 SAR per 100 g | 1.25 SAR per 100 g |
| 0053399 | خفايظ بامبي مولود 3 \* 16 حفاظة | الحمدانية 12.46 | the price leans to one piece, but the name shows the count | "خفايظ بامبي مولود 16 حفاظة": 0.78 SAR per piece | pack of 3: 0.26 SAR per piece | 0.48 SAR per piece |
| 1090277 | رز (ديرة الخير) بسمتي 4 \* 10 كجم | الحرازات 52 | the price leans to one piece, but the name shows the count | "رز (ديرة الخير) بسمتي 10 كجم": 0.52 SAR per 100 g | pack of 4: 0.13 SAR per 100 g | 0.34 SAR per 100 g |
| 1090271 | رز الخير بسمتي هندي 4 \* 10 كجم | الحمدانية 66.42 | the price leans to one piece, but the name shows the count | "رز الخير بسمتي هندي 10 كجم": 0.66 SAR per 100 g | pack of 4: 0.17 SAR per 100 g | 0.34 SAR per 100 g |
| 1090330 | رز بدور مصري 4 \* 5 كجم | كيلو 14 29.5، الحرازات 28.5 | the price leans to one piece, but the name shows the count | "رز بدور مصري 5 كجم": 0.57 SAR per 100 g | pack of 4: 0.14 SAR per 100 g | 0.35 SAR per 100 g |
| 1090660 | رز بسمتي هياف 4 \* 10 كجم | كيلو 14 66.5 | the price leans to one piece, but the name shows the count | "رز بسمتي هياف 10 كجم": 0.66 SAR per 100 g | pack of 4: 0.17 SAR per 100 g | 0.34 SAR per 100 g |
| 1090285 | رز ميرا امريكي ذهبي 4 \* 10 كجم | الحمدانية 58 | the price leans to one piece, but the name shows the count | "رز ميرا امريكي ذهبي 10 كجم": 0.58 SAR per 100 g | pack of 4: 0.14 SAR per 100 g | 0.34 SAR per 100 g |
| 1090419 | رز ميرا امريكي ذهبي 4 \* 5 كجم | كيلو 14 34.5، الحمدانية 31.5 | the price leans to one piece, but the name shows the count | "رز ميرا امريكي ذهبي 5 كجم": 0.63 SAR per 100 g | pack of 4: 0.16 SAR per 100 g | 0.35 SAR per 100 g |
| 0051341 | زبادي يوناني فرولة ندى ربطة 3 \* 160ملي | كيلو 14 3 | the price leans to one piece, but the name shows the count | "زبادي يوناني فرولة ندى ربطة 160ملي": 1.88 SAR per 100 ml | pack of 3: 0.63 SAR per 100 ml | 1.39 SAR per 100 ml |
| 1030689 | زبدة لورباك رذاذ التحمير 8 \* 200 مل | كيلو 14 27، الحرازات 26.75 | the price looks like the whole pack | "زبدة لورباك رذاذ التحمير 200 مل": 13.38 SAR per 100 ml | pack of 8: 1.67 SAR per 100 ml | 1.33 SAR per 100 ml |
| 1060032 | زيت شمس صافولا دوار الشمس 2 \* 9 لتر | المحاميد 86، كيلو 14 84، الحرازات 88 | the price leans to one piece, but the name shows the count | "زيت شمس صافولا دوار الشمس 9 لتر": 0.93 SAR per 100 ml | pack of 2: 0.47 SAR per 100 ml | 0.82 SAR per 100 ml |
| 1060007 | زيت عافية ذرة 2 \* 9 لتر | المحاميد 99، كيلو 14 105، الحرازات 99 | the price leans to one piece, but the name shows the count | "زيت عافية ذرة 9 لتر": 1.10 SAR per 100 ml | pack of 2: 0.55 SAR per 100 ml | 0.82 SAR per 100 ml |
| 0049502 | زيتون اسباني كبير 180/160 ليبر اتوس 2\*5 كجم | كيلو 14 111.41 | the price leans to one piece, but the name shows the count | "زيتون اسباني كبير 180/160 ليبر اتوس 5 كجم": 2.23 SAR per 100 g | pack of 2: 1.11 SAR per 100 g | 1.62 SAR per 100 g |
| 1080875 | زيتون اسود اجروليف اكورسا 2 \* 5 كيلو | كيلو 14 98، الحمدانية 138.46 | the price leans to one piece, but the name shows the count | "زيتون اسود اجروليف اكورسا 5 كيلو": 1.96 SAR per 100 g | pack of 2: 0.98 SAR per 100 g | 1.62 SAR per 100 g |
| 0041988 | زيتون اسود اكورسا بريميم 2 \* 5 كجم | المحاميد 100، الحمدانية 100 | the price leans to one piece, but the name shows the count | "زيتون اسود اكورسا بريميم 5 كجم": 2.00 SAR per 100 g | pack of 2: 1.00 SAR per 100 g | 1.62 SAR per 100 g |
| 1050024 | ساديا انصاف صدور دجاج مجمد 4 \* 2.5 كجم | المحاميد 68، كيلو 14 68، الحمدانية 68، الحرازات 68 | the price leans to one piece, but the name shows the count | "ساديا انصاف صدور دجاج مجمد 2.5 كجم": 2.72 SAR per 100 g | pack of 4: 0.68 SAR per 100 g | 1.89 SAR per 100 g |
| 1010233 | صابون اريال اخضر 4 \* 5 كجم | المحاميد 53.5، كيلو 14 53.5 | the price leans to one piece, but the name shows the count | "صابون اريال اخضر 5 كجم": 1.07 SAR per 100 g | pack of 4: 0.27 SAR per 100 g | 0.62 SAR per 100 g |
| 1093921 | صابون اريال اخضر 4 \* 5 كيلو | المحاميد 53.5، الحمدانية 53.5، الحرازات 46 | the price leans to one piece, but the name shows the count | "صابون اريال اخضر 5 كيلو": 0.92 SAR per 100 g | pack of 4: 0.23 SAR per 100 g | 0.62 SAR per 100 g |
| 0045105 | صابون اريال اخضر اكياس 3 \* 7 كجم | المحاميد 58.5، كيلو 14 63، الحمدانية 65.5 | the price leans to one piece, but the name shows the count | "صابون اريال اخضر اكياس 7 كجم": 0.84 SAR per 100 g | pack of 3: 0.28 SAR per 100 g | 0.62 SAR per 100 g |
| 1010232 | صابون اريال ازرق 4 \* 5 كجم | المحاميد 53.5، كيلو 14 48، الحمدانية 53.5، الحرازات 46 | the price leans to one piece, but the name shows the count | "صابون اريال ازرق 5 كجم": 0.92 SAR per 100 g | pack of 4: 0.23 SAR per 100 g | 0.62 SAR per 100 g |
| 0045104 | صابون اريال ازرق اكياس 3\*7 ك | المحاميد 58.42، كيلو 14 63، الحمدانية 65.5، الحرازات 58.42 | the price leans to one piece, but the name shows the count | "صابون اريال ازرق اكياس 7 ك": 0.83 SAR per 100 g | pack of 3: 0.28 SAR per 100 g | 0.62 SAR per 100 g |
| 1012013 | صابون الطاووس منوع شد 4 \* 125 جم | الحرازات 12 | the price leans to one piece, but the name shows the count | "صابون الطاووس منوع شد 125 جم": 9.60 SAR per 100 g | pack of 4: 2.40 SAR per 100 g | 6.09 SAR per 100 g |
| 0048277 | صابون بودرة داك عادي 2\*5 كجم | كيلو 14 42.5 | the price leans to one piece, but the name shows the count | "صابون بودرة داك عادي 5 كجم": 0.85 SAR per 100 g | pack of 2: 0.43 SAR per 100 g | 0.62 SAR per 100 g |
| 0046065 | صابون بونكس ذهب وردي 3 \* 6 كجم | المحاميد 51، كيلو 14 51 | the price leans to one piece, but the name shows the count | "صابون بونكس ذهب وردي 6 كجم": 0.85 SAR per 100 g | pack of 3: 0.28 SAR per 100 g | 0.65 SAR per 100 g |
| 0046066 | صابون بونكس لافندر اوتوميتك 3 \* 6 كجم | الحرازات 51 | the price leans to one piece, but the name shows the count | "صابون بونكس لافندر اوتوميتك 6 كجم": 0.85 SAR per 100 g | pack of 3: 0.28 SAR per 100 g | 0.65 SAR per 100 g |
| 1010934 | صابون تايد اخضر سريع الذوبان الاصلي 3 \* 7 كجم | الحمدانية 63.5، الحرازات 57.5 | the price leans to one piece, but the name shows the count | "صابون تايد اخضر سريع الذوبان الاصلي 7 كجم": 0.82 SAR per 100 g | pack of 3: 0.27 SAR per 100 g | 0.62 SAR per 100 g |
| 1011343 | صابون تايد ازرق سريع الذوبان الاصلي 3 \* 7 كجم | المحاميد 63.5، كيلو 14 57.5 | the price leans to one piece, but the name shows the count | "صابون تايد ازرق سريع الذوبان الاصلي 7 كجم": 0.82 SAR per 100 g | pack of 3: 0.27 SAR per 100 g | 0.62 SAR per 100 g |
| 0051756 | صابون فيري ليمون 4\*2.2 لتر | المحاميد 31، كيلو 14 32.5، الحمدانية 31.5، الحرازات 32.5 | the price leans to one piece, but the name shows the count | "صابون فيري ليمون 2.2 لتر": 1.41 SAR per 100 ml | pack of 4: 0.35 SAR per 100 ml | 0.83 SAR per 100 ml |
| 1050216 | صدور دجاج طرية امريكانا 5 \* 2 كيلو | كيلو 14 56 | the price leans to one piece, but the name shows the count | "صدور دجاج طرية امريكانا 2 كيلو": 2.80 SAR per 100 g | pack of 5: 0.56 SAR per 100 g | 1.71 SAR per 100 g |
| 0030025 | عجينة تمر الخماش 3 \* 5 كجم | المحاميد 25، كيلو 14 25 | the price leans to one piece, but the name shows the count | "عجينة تمر الخماش 5 كجم": 0.50 SAR per 100 g | pack of 3: 0.17 SAR per 100 g | 0.40 SAR per 100 g |
| 1082789 | عسل سيدرا شهد 4\* 3 كجم | المحاميد 89.95، كيلو 14 89.95، الحمدانية 89.95 | the price leans to one piece, but the name shows the count | "عسل سيدرا شهد 3 كجم": 3.00 SAR per 100 g | pack of 4: 0.75 SAR per 100 g | 1.62 SAR per 100 g |
| 1081637 | عسل نحل طبيعي كشمير 4 \* 2 كيلو | المحاميد 57.5، كيلو 14 57.5 | the price leans to one piece, but the name shows the count | "عسل نحل طبيعي كشمير 2 كيلو": 2.88 SAR per 100 g | pack of 4: 0.72 SAR per 100 g | 1.47 SAR per 100 g |
| 1081656 | عسل نحل كشمير 4 \* 1.5 كيلو | المحاميد 46، الحمدانية 47، الحرازات 40.25 | the price leans to one piece, but the name shows the count | "عسل نحل كشمير 1.5 كيلو": 2.68 SAR per 100 g | pack of 4: 0.67 SAR per 100 g | 1.60 SAR per 100 g |
| 1072583 | غندور يمامه كيك ماربل عائلة شوكولاتة 2 \* 230 جم | المحاميد 10، كيلو 14 11، الحمدانية 10.95، الحرازات 10 | the price leans to one piece, but the name shows the count | "غندور يمامه كيك ماربل عائلة شوكولاتة 230 جم": 4.35 SAR per 100 g | pack of 2: 2.17 SAR per 100 g | 3.75 SAR per 100 g |
| 1010157 | فام كلاسيك ماكسي بالاجنحة كبير 2 \* 60 حبة | كيلو 14 25.5 | the price leans to one piece, but the name shows the count | "فام كلاسيك ماكسي بالاجنحة كبير 60 حبة": 0.42 SAR per piece | pack of 2: 0.21 SAR per piece | 0.83 SAR per piece |
| 1050808 | فلافل الكبير مجمد 5 \* 1 كيلو | الحرازات 34.5 | the price leans to one piece, but the name shows the count | "فلافل الكبير مجمد 1 كيلو": 3.45 SAR per 100 g | pack of 5: 0.69 SAR per 100 g | 1.85 SAR per 100 g |
| 1013164 | كريم شعر فاتيكا الحبة السوداء التركية 2 \* 140 مل | الحمدانية 11.5، الحرازات 11.25 | the price leans to one piece, but the name shows the count | "كريم شعر فاتيكا الحبة السوداء التركية 140 مل": 8.04 SAR per 100 ml | pack of 2: 4.02 SAR per 100 ml | 6.60 SAR per 100 ml |
| 1013163 | كريم شعر فاتيكا صبار وجرجير 2 \* 140 مل | كيلو 14 11.95، الحرازات 12.5 | the price leans to one piece, but the name shows the count | "كريم شعر فاتيكا صبار وجرجير 140 مل": 8.54 SAR per 100 ml | pack of 2: 4.27 SAR per 100 ml | 6.60 SAR per 100 ml |
| 1010932 | كريم شعر فاتيكا منز طبيعي مقاومة تساقط 2 \* 140 مل | الحرازات 12.5 | the price leans to one piece, but the name shows the count | "كريم شعر فاتيكا منز طبيعي مقاومة تساقط 140 مل": 8.93 SAR per 100 ml | pack of 2: 4.46 SAR per 100 ml | 6.60 SAR per 100 ml |
| 1010635 | كلوركس للملابس الملونة رائحة الزهور 4 \* 3 لتر | كيلو 14 39 | the price leans to one piece, but the name shows the count | "كلوركس للملابس الملونة رائحة الزهور 3 لتر": 1.30 SAR per 100 ml | pack of 4: 0.33 SAR per 100 ml | 0.67 SAR per 100 ml |
| 1013939 | كلوركس للملابس الملونة عادي 4 \* 3 لتر | المحاميد 39، كيلو 14 39، الحرازات 41 | the price leans to one piece, but the name shows the count | "كلوركس للملابس الملونة عادي 3 لتر": 1.30 SAR per 100 ml | pack of 4: 0.33 SAR per 100 ml | 0.67 SAR per 100 ml |
| 1072311 | كيك براوني شوكولاتة المراعي 4 \* 50 جم | الحمدانية 2.5 | the price leans to one piece, but the name shows the count | "كيك براوني شوكولاتة المراعي 50 جم": 5.00 SAR per 100 g | pack of 4: 1.25 SAR per 100 g | 3.33 SAR per 100 g |
| 1081073 | لبنة تركي غزال \ الواحة4 \* 2.75 كجم | كيلو 14 43.7 | the price leans to one piece, but the name shows the count | "لبنة تركي غزال \ الواحة2.75 كجم": 1.59 SAR per 100 g | pack of 4: 0.40 SAR per 100 g | 0.80 SAR per 100 g |
| 1030978 | لبنة نادك 2 \* 200 جم | المحاميد 9 | the price leans to one piece, but the name shows the count | "لبنة نادك 200 جم": 4.50 SAR per 100 g | pack of 2: 2.25 SAR per 100 g | 3.38 SAR per 100 g |
| 0052318 | لبنة ندي تركية 2\*410 جم | كيلو 14 16.5 | the price leans to one piece, but the name shows the count | "لبنة ندي تركية 410 جم": 4.02 SAR per 100 g | pack of 2: 2.01 SAR per 100 g | 3.14 SAR per 100 g |
| 1072726 | لوزين كب كيك فانيلا 18 \* 30 جم | كيلو 14 13، الحرازات 13 | the price looks like the whole pack (pickup only for now) | "لوزين كب كيك فانيلا 30 جم": 43.33 SAR per 100 g | pack of 18: 2.41 SAR per 100 g | 3.64 SAR per 100 g |
| 0047679 | مربي فراولة سوري ديلي 4 \* 4.75 كجم | كيلو 14 60 | the price leans to one piece, but the name shows the count | "مربي فراولة سوري ديلي 4.75 كجم": 1.26 SAR per 100 g | pack of 4: 0.32 SAR per 100 g | 0.64 SAR per 100 g |
| 1052887 | مرتديلا لحم بقري سادة نجم الطيب 4 \* 2.5كم | الحرازات 92 | the price leans to one piece, but the name shows the count | "مرتديلا لحم بقري سادة نجم الطيب 2.5كم": 3.68 SAR per 100 g | pack of 4: 0.92 SAR per 100 g | 1.89 SAR per 100 g |
| 0052510 | مسحوق غسيل العمدة مع غطاء 3\*5 كجم | المحاميد 35.5، كيلو 14 33.95، الحرازات 38.5 | the price leans to one piece, but the name shows the count | "مسحوق غسيل العمدة مع غطاء 5 كجم": 0.68 SAR per 100 g | pack of 3: 0.23 SAR per 100 g | 0.54 SAR per 100 g |
| 0040104 | مناديل تنظيف جونسون التيميت 3 \* 48 قطعة | كيلو 14 10، الحمدانية 10 | the price leans to one piece, but the name shows the count | "مناديل تنظيف جونسون التيميت 48 قطعة": 0.21 SAR per piece | pack of 3: 0.069 SAR per piece | 0.13 SAR per piece |
| 0047024 | مناديل سيفين هانج 5 \* 1800 مناديل | كيلو 14 13 | the price leans to one piece, but the name shows the count | "مناديل سيفين هانج 1800 مناديل": 0.0072 SAR per piece | pack of 5: 0.0014 SAR per piece | 0.0040 SAR per piece |
| 0039717 | مناديل مطبخ اونو بلس 3 \* 8 رول \* 45 منديل | كيلو 14 15.5 | the price leans to one piece, but the name shows the count | "مناديل مطبخ اونو بلس 8 رول \* 45 منديل": 1.94 SAR per piece | pack of 3: 0.65 SAR per piece | 1.40 SAR per piece |
| 0049804 | مناديل نقي ناعمة معلقة 5\*1800 منديل | كيلو 14 15، الحرازات 13 | the price leans to one piece, but the name shows the count | "مناديل نقي ناعمة معلقة 1800 منديل": 0.0072 SAR per piece | pack of 5: 0.0014 SAR per piece | 0.0040 SAR per piece |
| 0052481 | مناديل وايت كبير 5 \* 2000 منديل مفرد | كيلو 14 15.5، الحمدانية 14.75 | the price leans to one piece, but the name shows the count | "مناديل وايت كبير 2000 منديل مفرد": 0.0074 SAR per piece | pack of 5: 0.0015 SAR per piece | 0.0040 SAR per piece |
| 1014237 | ورق حمام جلاكسي (11 سم \* 10 رول ) 4 \* 170 ورقة | الحمدانية 17.5 | the price leans to one piece, but the name shows the count | "ورق حمام جلاكسي (11 سم \* 10 رول ) 170 ورقة": 0.10 SAR per piece | pack of 4: 0.026 SAR per piece | 0.067 SAR per piece |
| 1093612 | ورق مطبخ سندس كيتشن 4 \* 6 رول 26.5 سم | كيلو 14 10.5 | the price leans to one piece, but the name shows the count | "ورق مطبخ سندس كيتشن 6 رول 26.5 سم": 1.75 SAR per piece | pack of 4: 0.44 SAR per piece | 1.17 SAR per piece |

### Optional: 176

Small packs the price cannot decide. Keeping the count is the safe default, so these stay on the site and can wait.

| Id | Name in the POS | Price in each branch (SAR) | Why it is asked | If the price is for one piece, the site shows | If it is for the whole pack | Usual price for that size |
| --- | --- | --- | --- | --- | --- | --- |
| 1090259 | ارز ابو بنت امريكي 4 \* 5 كجم | كيلو 14 42، الحرازات 42 | the price does not tell | "ارز ابو بنت امريكي 5 كجم": 0.84 SAR per 100 g | pack of 4: 0.21 SAR per 100 g | 0.35 SAR per 100 g |
| 1090368 | ارز ابو سنبلتين مزة هندي 4 \* 10 كيلو | المحاميد 69، الحمدانية 78.75، الحرازات 69.5 | the price does not tell | "ارز ابو سنبلتين مزة هندي 10 كيلو": 0.69 SAR per 100 g | pack of 4: 0.17 SAR per 100 g | 0.34 SAR per 100 g |
| 1090265 | ارز ابو سيوف امريكي 4 \* 10 كجم | كيلو 14 95، الحمدانية 94 | the price does not tell | "ارز ابو سيوف امريكي 10 كجم": 0.94 SAR per 100 g | pack of 4: 0.24 SAR per 100 g | 0.34 SAR per 100 g |
| 1090252 | ارز ابو كاس مزة بسمتي 4 \* 10 كجم | كيلو 14 79، الحرازات 79 | the price does not tell | "ارز ابو كاس مزة بسمتي 10 كجم": 0.79 SAR per 100 g | pack of 4: 0.20 SAR per 100 g | 0.34 SAR per 100 g |
| 1090388 | ارز الرشيد بسمتي مزه 4 \* 10 كجم | المحاميد 79، الحمدانية 79، الحرازات 79 | the price does not tell | "ارز الرشيد بسمتي مزه 10 كجم": 0.79 SAR per 100 g | pack of 4: 0.20 SAR per 100 g | 0.34 SAR per 100 g |
| 1090248 | ارز الشعلان بسمتي هندي 4 \* 10 كجم | المحاميد 75.5، كيلو 14 76، الحرازات 74 | the price does not tell | "ارز الشعلان بسمتي هندي 10 كجم": 0.74 SAR per 100 g | pack of 4: 0.18 SAR per 100 g | 0.34 SAR per 100 g |
| 1091077 | ارز العائلة بسمتي عنبر ابيض(خيش)4\*10كجم | الحمدانية 83.5، الحرازات 85 | the price does not tell | "ارز العائلة بسمتي عنبر ابيض(خيش)10كجم": 0.83 SAR per 100 g | pack of 4: 0.21 SAR per 100 g | 0.34 SAR per 100 g |
| 0043725 | ارز الفخامة بسمتي ابيض 2 \* 10 كجم | المحاميد 68، كيلو 14 68، الحرازات 68 | the price does not tell | "ارز الفخامة بسمتي ابيض 10 كجم": 0.68 SAR per 100 g | pack of 2: 0.34 SAR per 100 g | 0.34 SAR per 100 g |
| 1090372 | ارز المها بنجابي هندي بسمتي 4 \* 10 كيلو | كيلو 14 91 | the price does not tell | "ارز المها بنجابي هندي بسمتي 10 كيلو": 0.91 SAR per 100 g | pack of 4: 0.23 SAR per 100 g | 0.34 SAR per 100 g |
| 1090385 | ارز الوليمة ستايل 4 \* 10 كجم | المحاميد 77، كيلو 14 77، الحمدانية 76، الحرازات 77 | the price does not tell | "ارز الوليمة ستايل 10 كجم": 0.76 SAR per 100 g | pack of 4: 0.19 SAR per 100 g | 0.34 SAR per 100 g |
| 1090286 | ارز اوسان قطم 4 \* 10 كجم | المحاميد 73، كيلو 14 70، الحمدانية 70.95 | the price does not tell | "ارز اوسان قطم 10 كجم": 0.70 SAR per 100 g | pack of 4: 0.18 SAR per 100 g | 0.34 SAR per 100 g |
| 1090302 | ارز بسمتي تيلدا 4 \* 5 كيلو | الحمدانية 65 | the price does not tell | "ارز بسمتي تيلدا 5 كيلو": 1.30 SAR per 100 g | pack of 4: 0.33 SAR per 100 g | 0.35 SAR per 100 g |
| 1091270 | ارز بسمتي حبة طويل مهران 4 \* 5 كجم | المحاميد 44، الحمدانية 44، الحرازات 49 | the price does not tell | "ارز بسمتي حبة طويل مهران 5 كجم": 0.88 SAR per 100 g | pack of 4: 0.22 SAR per 100 g | 0.35 SAR per 100 g |
| 1090941 | ارز بسمتي كرنل مهران 4 \* 5 كجم | المحاميد 44، كيلو 14 48، الحمدانية 44، الحرازات 49 | the price does not tell | "ارز بسمتي كرنل مهران 5 كجم": 0.88 SAR per 100 g | pack of 4: 0.22 SAR per 100 g | 0.35 SAR per 100 g |
| 1090415 | ارز جرين فارمز متوسط الحبة درجة اولى مصري 4\*5 كجم | كيلو 14 35 | the price does not tell | "ارز جرين فارمز متوسط الحبة درجة اولى مصري 5 كجم": 0.70 SAR per 100 g | pack of 4: 0.18 SAR per 100 g | 0.35 SAR per 100 g |
| 0040837 | ارز جوري 4\* 10 كجم | الحرازات 68 | the price does not tell | "ارز جوري 10 كجم": 0.68 SAR per 100 g | pack of 4: 0.17 SAR per 100 g | 0.34 SAR per 100 g |
| 1090359 | ارز ذائقة مندي سيلا 4 \* 10 كيلو | كيلو 14 69 | the price does not tell | "ارز ذائقة مندي سيلا 10 كيلو": 0.69 SAR per 100 g | pack of 4: 0.17 SAR per 100 g | 0.34 SAR per 100 g |
| 1090361 | ارز كرنل ذائقة 4 \* 10 كيلو | الحمدانية 83 | the price does not tell | "ارز كرنل ذائقة 10 كيلو": 0.83 SAR per 100 g | pack of 4: 0.21 SAR per 100 g | 0.34 SAR per 100 g |
| 1090352 | ارز مزة بسمتي السفير 4 \* 10 كيلو | كيلو 14 68 | the price does not tell | "ارز مزة بسمتي السفير 10 كيلو": 0.68 SAR per 100 g | pack of 4: 0.17 SAR per 100 g | 0.34 SAR per 100 g |
| 0052390 | ارز نادر استيم عنبر 4\*5 كجم | كيلو 14 43 | the price does not tell | "ارز نادر استيم عنبر 5 كجم": 0.86 SAR per 100 g | pack of 4: 0.21 SAR per 100 g | 0.35 SAR per 100 g |
| 1032642 | اكتمل تعزيز مناعتك الصافي فراولة 4\*93 جرام | كيلو 14 12.5، الحمدانية 12.5، الحرازات 12.5 | the price does not tell | "اكتمل تعزيز مناعتك الصافي فراولة 93 جرام": 13.44 SAR per 100 g | pack of 4: 3.36 SAR per 100 g | 3.44 SAR per 100 g |
| 1032641 | اكتمل تعزيز مناعتك توت مشكل الصافي 4\*93 جرام | الحمدانية 12.5، الحرازات 12.5 | the price does not tell | "اكتمل تعزيز مناعتك توت مشكل الصافي 93 جرام": 13.44 SAR per 100 g | pack of 4: 3.36 SAR per 100 g | 3.44 SAR per 100 g |
| 1032640 | اكتمل فواكة مشكلة تعزيز مناعتك الصافي 4\*93 جرام | كيلو 14 12.95، الحرازات 13 | the price does not tell | "اكتمل فواكة مشكلة تعزيز مناعتك الصافي 93 جرام": 13.92 SAR per 100 g | pack of 4: 3.48 SAR per 100 g | 3.44 SAR per 100 g |
| 1093598 | امريكانا كوكيز طريه بزبدة الفول السوداني 4 \* 40 جم | الحمدانية 8.2 | the price does not tell | "امريكانا كوكيز طريه بزبدة الفول السوداني 40 جم": 20.50 SAR per 100 g | pack of 4: 5.13 SAR per 100 g | 3.64 SAR per 100 g |
| 1070968 | امريكانا كوكيز طريه بقطع الشوكلاتة 4 \* 40 جم | المحاميد 21.85، الحمدانية 8.2 | the price does not tell | "امريكانا كوكيز طريه بقطع الشوكلاتة 40 جم": 20.50 SAR per 100 g | pack of 4: 5.13 SAR per 100 g | 3.64 SAR per 100 g |
| 0041695 | باذنجان مكدوس سوري الجوهرة 2 \* 7 كجم | كيلو 14 135.56، الحرازات 135.56 | the price does not tell | "باذنجان مكدوس سوري الجوهرة 7 كجم": 1.94 SAR per 100 g | pack of 2: 0.97 SAR per 100 g | 1.20 SAR per 100 g |
| 0047645 | باكنج بودرة غذائي سطل 2 \* 5 كجم | كيلو 14 50 | the price does not tell | "باكنج بودرة غذائي سطل 5 كجم": 1.00 SAR per 100 g | pack of 2: 0.50 SAR per 100 g | 0.66 SAR per 100 g |
| 1011259 | بامبرز شنطة رقم 3 العبوة الضخمة 2 \* 68 حفاظة | كيلو 14 75 | the price does not tell | "بامبرز شنطة رقم 3 العبوة الضخمة 68 حفاظة": 1.10 SAR per piece | pack of 2: 0.55 SAR per piece | 0.67 SAR per piece |
| 1011284 | بامبي سانيتا رقم 1 صغير 3 \* 19 حفاظة | المحاميد 11.5 | the price does not tell | "بامبي سانيتا رقم 1 صغير 19 حفاظة" | pack of 3 |  |
| 0051675 | برسيل باور جل 3 \* 5 لتر | الحمدانية 72 | the price does not tell | "برسيل باور جل 5 لتر": 1.44 SAR per 100 ml | pack of 3: 0.48 SAR per 100 ml | 0.67 SAR per 100 ml |
| 1015783 | برسيل جل لافندر 3 \* 7 لتر | كيلو 14 83، الحرازات 92 | the price does not tell | "برسيل جل لافندر 7 لتر": 1.19 SAR per 100 ml | pack of 3: 0.40 SAR per 100 ml | 0.45 SAR per 100 ml |
| 0051674 | برسيل جل ورد ابيض 3 \* 5 لتر | الحمدانية 72 | the price does not tell | "برسيل جل ورد ابيض 5 لتر": 1.44 SAR per 100 ml | pack of 3: 0.48 SAR per 100 ml | 0.67 SAR per 100 ml |
| 0042089 | بروفيشنال صدر ديك رومي مدخن سيارا 5 \* 1300 جم | الحرازات 100 | the price does not tell | "بروفيشنال صدر ديك رومي مدخن سيارا 1300 جم": 7.69 SAR per 100 g | pack of 5: 1.54 SAR per 100 g | 1.86 SAR per 100 g |
| 1073590 | برونتو كوكيز بقطع الشوكولاتة 4 \* 40 جم | المحاميد 10، الحمدانية 10 | the price does not tell | "برونتو كوكيز بقطع الشوكولاتة 40 جم": 25.00 SAR per 100 g | pack of 4: 6.25 SAR per 100 g | 3.64 SAR per 100 g |
| 050217 | بطارية توشبيا ريموت 4 \* 12 حبات المطور | كيلو 14 17، الحمدانية 18 | the price does not tell | "بطارية توشبيا ريموت 12 حبات المطور": 1.42 SAR per piece | pack of 4: 0.35 SAR per piece | 0.24 SAR per piece |
| 050177 | بطارية توشيبا ريموت 2 \* 12 حبات المطور | الحمدانية 8.5 | the price does not tell | "بطارية توشيبا ريموت 12 حبات المطور": 0.71 SAR per piece | pack of 2: 0.35 SAR per piece | 0.24 SAR per piece |
| 050372 | بطارية توشيبا قلم 4 \* 12 حبات | كيلو 14 17، الحمدانية 18 | the price does not tell | "بطارية توشيبا قلم 12 حبات": 1.42 SAR per piece | pack of 4: 0.35 SAR per piece | 0.57 SAR per piece |
| 1050252 | بطاطس القلي السنبلة 4 \* 2.5 جم | الحرازات 19 | the price does not tell | "بطاطس القلي السنبلة 2.5 جم" | pack of 4 |  |
| 1052760 | بطاطس مجمد سيارا مقلية 4 \* 2.5 جم | كيلو 14 24، الحمدانية 24.25، الحرازات 22.95 | the price does not tell | "بطاطس مجمد سيارا مقلية 2.5 جم" | pack of 4 |  |
| 1051438 | بوب كورن دجاج الكبير 5 \* 750 جم | الحمدانية 47 | the price does not tell | "بوب كورن دجاج الكبير 750 جم": 6.27 SAR per 100 g | pack of 5: 1.25 SAR per 100 g | 1.89 SAR per 100 g |
| 1011303 | بيبي جوي جامبو رقم 5 كبير جدا 3 \* 40 حفاضة | المحاميد 61، كيلو 14 61، الحمدانية 64.5، الحرازات 61 | the price does not tell | "بيبي جوي جامبو رقم 5 كبير جدا 40 حفاضة": 1.52 SAR per piece | pack of 3: 0.51 SAR per piece | 0.42 SAR per piece |
| 1010149 | بيبي جوي رقم 6 كبير جدا شد 4 \* 19 حبة | المحاميد 39.5، كيلو 14 39.5، الحمدانية 43، الحرازات 39.5 | the price does not tell | "بيبي جوي رقم 6 كبير جدا شد 19 حبة" | pack of 4 |  |
| 1011253 | بيبي جوي شنطة رقم ( 4 ) 3 \* 48 حبة | المحاميد 61، كيلو 14 61، الحمدانية 64.5، الحرازات 61 | the price does not tell | "بيبي جوي شنطة رقم ( 4 ) 48 حبة": 1.27 SAR per piece | pack of 3: 0.42 SAR per piece | 0.73 SAR per piece |
| 1011289 | بيبي جوي شنطة كبير جدا رقم ( 5 ) 3\*52 حبة | المحاميد 83، الحمدانية 79، الحرازات 74.5 | the price does not tell | "بيبي جوي شنطة كبير جدا رقم ( 5 ) 52 حبة": 1.43 SAR per piece | pack of 3: 0.48 SAR per piece | 0.73 SAR per piece |
| 1011256 | بيبي جوي شنطة كبير جدا رقم ( 6 ) 3 \* 38 حفاظة | المحاميد 78، كيلو 14 75، الحمدانية 79، الحرازات 74.5 | the price does not tell | "بيبي جوي شنطة كبير جدا رقم ( 6 ) 38 حفاظة": 1.96 SAR per piece | pack of 3: 0.65 SAR per piece | 0.42 SAR per piece |
| 1011292 | بيبي جوي شنطة كلوت كبيرجدا رقم ( 5 ) 3 \* 44 حبة | كيلو 14 73.5 | the price does not tell | "بيبي جوي شنطة كلوت كبيرجدا رقم ( 5 ) 44 حبة": 1.67 SAR per piece | pack of 3: 0.56 SAR per piece | 0.73 SAR per piece |
| 1013694 | بيبي جوي كلوت مضغوط رقم 7 كبيرجدا 3 \* 26 حبة . | المحاميد 62، كيلو 14 62، الحمدانية 64.5، الحرازات 72 | the price does not tell | "بيبي جوي كلوت مضغوط رقم 7 كبيرجدا 26 حبة .": 2.38 SAR per piece | pack of 3: 0.79 SAR per piece | 0.42 SAR per piece |
| 1011296 | بيبي جوي وسط رقم ( 3 ) 4 \* 34 حفاضة | المحاميد 39.5، كيلو 14 39.5، الحمدانية 43، الحرازات 39.5 | the price does not tell | "بيبي جوي وسط رقم ( 3 ) 34 حفاضة": 1.16 SAR per piece | pack of 4: 0.29 SAR per piece | 0.42 SAR per piece |
| 1011267 | بيبي جوي وسط رقم ( 4 ) 4 \* 32 حفاضة | المحاميد 39.5، كيلو 14 39.5، الحمدانية 43، الحرازات 39.5 | the price does not tell | "بيبي جوي وسط رقم ( 4 ) 32 حفاضة": 1.23 SAR per piece | pack of 4: 0.31 SAR per piece | 0.42 SAR per piece |
| 1011295 | بيبي جوي وسط رقم ( 5 ) 4\*27 حفاظة | المحاميد 39.5، كيلو 14 39.5، الحمدانية 43.75 | the price does not tell | "بيبي جوي وسط رقم ( 5 ) 27 حفاظة": 1.46 SAR per piece | pack of 4: 0.37 SAR per piece | 0.42 SAR per piece |
| 1011243 | تيمو كبير جدا رقم ( 5 ) 4 \* 28 حفاظة | كيلو 14 24، الحمدانية 24.5، الحرازات 24 | the price does not tell | "تيمو كبير جدا رقم ( 5 ) 28 حفاظة": 0.86 SAR per piece | pack of 4: 0.21 SAR per piece | 0.42 SAR per piece |
| 1032686 | جبنة بالقشطة المراعي 4 \* 108 جم | كيلو 14 18.5 | the price does not tell | "جبنة بالقشطة المراعي 108 جم": 17.13 SAR per 100 g | pack of 4: 4.28 SAR per 100 g | 5.25 SAR per 100 g |
| 1030609 | جبنة مثلثات البقرة الضاحكة 4 \* 8 قطعة 16 \* 480 جم | المحاميد 16، كيلو 14 16، الحمدانية 16، الحرازات 16 | the price does not tell | "جبنة مثلثات البقرة الضاحكة 8 قطعة 16 \* 480 جم" | pack of 4 |  |
| 0047785 | جبنة موزريلا برايد 4 \* 2.3 كجم | الحرازات 63 | the price does not tell | "جبنة موزريلا برايد 2.3 كجم": 2.74 SAR per 100 g | pack of 4: 0.68 SAR per 100 g | 0.80 SAR per 100 g |
| 1030598 | جبنة موزريلا داري المنجم 4 \*2.3 ك جم | كيلو 14 59 | the price does not tell | "جبنة موزريلا داري المنجم 2.3 ك جم": 2.57 SAR per 100 g | pack of 4: 0.64 SAR per 100 g | 0.80 SAR per 100 g |
| 0046097 | جبنة موزريلا نباتي بلوك فكتوريا 4 \* 2.3 كجم | كيلو 14 65 | the price does not tell | "جبنة موزريلا نباتي بلوك فكتوريا 2.3 كجم": 2.83 SAR per 100 g | pack of 4: 0.71 SAR per 100 g | 0.80 SAR per 100 g |
| 0046175 | جرينز جيلاتين عادي 12 \* 6 \* ( 5 \* 10 جم ) | كيلو 14 15 | the price does not tell | "جرينز جيلاتين عادي 12 \* 6 \* ( 10 جم )" | pack of 5 |  |
| 1011030 | حافظات تيمو كبير رقم 6 - 3 \* 40 حبة | كيلو 14 39 | the price does not tell | "حافظات تيمو كبير رقم 6 - 40 حبة": 0.97 SAR per piece | pack of 3: 0.33 SAR per piece | 0.17 SAR per piece |
| 0049591 | حبات فاكهة التنين مجفف بالتبريد 4\*1 كجم 4 كجم | كيلو 14 150.94 | the price does not tell | "حبات فاكهة التنين مجفف بالتبريد 1 كجم 4 كجم": 15.09 SAR per 100 g | pack of 4: 3.77 SAR per 100 g | 6.75 SAR per 100 g |
| 1011337 | حفائض بامبرز رقم 3 شد 2 \* 88 حبة | كيلو 14 92، الحمدانية 92 | the price does not tell | "حفائض بامبرز رقم 3 شد 88 حبة": 1.05 SAR per piece | pack of 2: 0.52 SAR per piece | 0.67 SAR per piece |
| 1011338 | حفائض بامبرز رقم 4 شد 2 \* 76 حبة | كيلو 14 107 | the price does not tell | "حفائض بامبرز رقم 4 شد 76 حبة": 1.41 SAR per piece | pack of 2: 0.70 SAR per piece | 0.67 SAR per piece |
| 1014945 | حفائض بامبي سانيتا اقتصادية رقم ( 3 ) 4 \* 36 حفاضة | الحمدانية 37.36 | the price does not tell | "حفائض بامبي سانيتا اقتصادية رقم ( 3 ) 36 حفاضة": 1.04 SAR per piece | pack of 4: 0.26 SAR per piece | 0.42 SAR per piece |
| 1012737 | حفائض بامبي سانيتا شنطة رقم ( 6 ) 2 \* 52 حفاضة | كيلو 14 79 | the price does not tell | "حفائض بامبي سانيتا شنطة رقم ( 6 ) 52 حفاضة": 1.52 SAR per piece | pack of 2: 0.76 SAR per piece | 0.73 SAR per piece |
| 1021495 | حفائض بيبي جوي كلوت رقم (8) 3 \* 20 حبة | المحاميد 63.95، كيلو 14 63، الحمدانية 63.95، الحرازات 62 | the price does not tell | "حفائض بيبي جوي كلوت رقم (8) 20 حبة": 3.10 SAR per piece | pack of 3: 1.03 SAR per piece | 0.44 SAR per piece |
| 0049992 | حفائض سانيتا بامبي صغير 4\*15 حبة | كيلو 14 14.5 | the price does not tell | "حفائض سانيتا بامبي صغير 15 حبة" | pack of 4 |  |
| 1014549 | حفائظ بيبي ستي كبير XXL ( رقم 6 ) 5 \* 40 حبة | كيلو 14 26، الحمدانية 27.5، الحرازات 28 | the price does not tell | "حفائظ بيبي ستي كبير XXL ( رقم 6 ) 40 حبة": 0.65 SAR per piece | pack of 5: 0.13 SAR per piece | 0.17 SAR per piece |
| 0052850 | حفاضات اطفال قود بيبي رقم 5 عبوة 4\*36 حفاض | كيلو 14 40.25، الحرازات 40.25 | the price does not tell | "حفاضات اطفال قود بيبي رقم 5 عبوة 36 حفاض": 1.12 SAR per piece | pack of 4: 0.28 SAR per piece | 0.42 SAR per piece |
| 0052849 | حفاضات اطفال قود بيبي رقم 6 عبوة 4\*32 حفاض | كيلو 14 40.25، الحرازات 40.25 | the price does not tell | "حفاضات اطفال قود بيبي رقم 6 عبوة 32 حفاض": 1.26 SAR per piece | pack of 4: 0.31 SAR per piece | 0.42 SAR per piece |
| 1013603 | حفاضات بيبي فاين مزدوج رقم (5) ماكسي 2 \* 56 حفاضة | الحرازات 59 | the price does not tell | "حفاضات بيبي فاين مزدوج رقم (5) ماكسي 56 حفاضة": 1.05 SAR per piece | pack of 2: 0.53 SAR per piece | 0.73 SAR per piece |
| 1015036 | حفاضات سوبر اكتف بيبي مقاس (6 كبير جدا) 4 \* 26 حبة | الحمدانية 23.5 | the price does not tell | "حفاضات سوبر اكتف بيبي مقاس (6 كبير جدا) 26 حبة": 0.90 SAR per piece | pack of 4: 0.23 SAR per piece | 0.42 SAR per piece |
| 1014017 | حفاضات فاين بيبي قل مزدوج 3\*40 حفاض رقم 5 | الحرازات 39.5 | the price does not tell | "حفاضات فاين بيبي قل مزدوج 40 حفاض رقم 5": 0.99 SAR per piece | pack of 3: 0.33 SAR per piece | 0.42 SAR per piece |
| 1015600 | حفاظة بامبي سانيتا رقم ( 5 ) 4 \* 28 حفاظة | كيلو 14 33.5 | the price does not tell | "حفاظة بامبي سانيتا رقم ( 5 ) 28 حفاظة": 1.20 SAR per piece | pack of 4: 0.30 SAR per piece | 0.42 SAR per piece |
| 1010212 | حفايض بيبي جوي رقم 7 كبير جدا 3 \* 34حفاظة | المحاميد 82، كيلو 14 75، الحمدانية 79، الحرازات 74.5 | the price does not tell | "حفايض بيبي جوي رقم 7 كبير جدا 34حفاظة": 2.19 SAR per piece | pack of 3: 0.73 SAR per piece | 0.42 SAR per piece |
| 0048489 | حفايض تيمو مولود جديد 4\*46 حبة | كيلو 14 24 | the price does not tell | "حفايض تيمو مولود جديد 46 حبة": 0.52 SAR per piece | pack of 4: 0.13 SAR per piece | 0.11 SAR per piece |
| 1071816 | حلاوة ديمة توفي حليب 4 \* 2.5 جم | الحرازات 38 | the price does not tell | "حلاوة ديمة توفي حليب 2.5 جم" | pack of 4 |  |
| 0046796 | حلاوة طحينية الفنار 4 \* 2 ك | المحاميد 42، كيلو 14 42، الحمدانية 42 | the price does not tell | "حلاوة طحينية الفنار 2 ك" | pack of 4 |  |
| 1081571 | خل ابيض طبيعي جالون بيدر الفارس 4 \* 3.7 لتر | المحاميد 13، كيلو 14 13، الحمدانية 13، الحرازات 13 | the price does not tell | "خل ابيض طبيعي جالون بيدر الفارس 3.7 لتر" | pack of 4 |  |
| 1081468 | خل رنا ابيض جوالين 4 \* 3.78 لتر | المحاميد 16، كيلو 14 16، الحمدانية 16، الحرازات 15.5 | the price does not tell | "خل رنا ابيض جوالين 3.78 لتر" | pack of 4 |  |
| 1052811 | دجاج الوطن مبرد قطعتين 2 \* 700 جم | الحمدانية 26 | the price does not tell | "دجاج الوطن مبرد قطعتين 700 جم": 3.71 SAR per 100 g | pack of 2: 1.86 SAR per 100 g | 1.94 SAR per 100 g |
| 1050616 | دجاج الوطنية فاخر 2 \* 500 جم | كيلو 14 21 | the price does not tell | "دجاج الوطنية فاخر 500 جم": 4.20 SAR per 100 g | pack of 2: 2.10 SAR per 100 g | 2.00 SAR per 100 g |
| 1050238 | دجاج رضوى مبرد 2 \* 700 جم | كيلو 14 26.5 | the price does not tell | "دجاج رضوى مبرد 700 جم": 3.79 SAR per 100 g | pack of 2: 1.89 SAR per 100 g | 1.94 SAR per 100 g |
| 0048271 | دجاج مبرد البوادي طبق 2 \* 500 جم | كيلو 14 18، الحرازات 18 | the price does not tell | "دجاج مبرد البوادي طبق 500 جم": 3.60 SAR per 100 g | pack of 2: 1.80 SAR per 100 g | 2.00 SAR per 100 g |
| 1090258 | رز ابو بنت امريكي 4 \* 10 كجم | المحاميد 72، كيلو 14 69، الحمدانية 69.9 | the price does not tell | "رز ابو بنت امريكي 10 كجم": 0.69 SAR per 100 g | pack of 4: 0.17 SAR per 100 g | 0.34 SAR per 100 g |
| 1090269 | رز ابو سيف امريكي 4 \* 10 كجم | الحمدانية 70، الحرازات 70 | the price does not tell | "رز ابو سيف امريكي 10 كجم": 0.70 SAR per 100 g | pack of 4: 0.18 SAR per 100 g | 0.34 SAR per 100 g |
| 1091256 | رز الشعلان بنجابي ابيض 4 \* 10 كجم | كيلو 14 78، الحمدانية 79.5 | the price does not tell | "رز الشعلان بنجابي ابيض 10 كجم": 0.78 SAR per 100 g | pack of 4: 0.19 SAR per 100 g | 0.34 SAR per 100 g |
| 1090405 | رز العائلة هندي بسمتي عنبر كيس بلاستك 4 \* 5 كجم | كيلو 14 47.5، الحمدانية 48.7، الحرازات 48 | the price does not tell | "رز العائلة هندي بسمتي عنبر كيس بلاستك 5 كجم": 0.95 SAR per 100 g | pack of 4: 0.24 SAR per 100 g | 0.35 SAR per 100 g |
| 1090256 | رز الوليمة بسمتي مزة 4 \* 10 كجم | المحاميد 81، كيلو 14 81، الحمدانية 82.5، الحرازات 81 | the price does not tell | "رز الوليمة بسمتي مزة 10 كجم": 0.81 SAR per 100 g | pack of 4: 0.20 SAR per 100 g | 0.34 SAR per 100 g |
| 1090332 | رز باب الهند بسمتي ابيض 4 \* 10 كجم | كيلو 14 120 | the price does not tell | "رز باب الهند بسمتي ابيض 10 كجم": 1.20 SAR per 100 g | pack of 4: 0.30 SAR per 100 g | 0.34 SAR per 100 g |
| 1090247 | رز بسمتي ابو كاس عنبر بشاور 4 \* 10 كجم | كيلو 14 82.95، الحمدانية 83 | the price does not tell | "رز بسمتي ابو كاس عنبر بشاور 10 كجم": 0.83 SAR per 100 g | pack of 4: 0.21 SAR per 100 g | 0.34 SAR per 100 g |
| 1090272 | رز بنجابي المهيدب 4 \* 10 كجم | المحاميد 95، كيلو 14 91، الحمدانية 89.9، الحرازات 93 | the price does not tell | "رز بنجابي المهيدب 10 كجم": 0.90 SAR per 100 g | pack of 4: 0.22 SAR per 100 g | 0.34 SAR per 100 g |
| 1091354 | رز ذائقة بنجابي 4 \* 10 كجم | المحاميد 72.5 | the price does not tell | "رز ذائقة بنجابي 10 كجم": 0.73 SAR per 100 g | pack of 4: 0.18 SAR per 100 g | 0.34 SAR per 100 g |
| 1090411 | رز هندي بسمتي العائلة عنبر 4 \* 10 كجم | كيلو 14 89 | the price does not tell | "رز هندي بسمتي العائلة عنبر 10 كجم": 0.89 SAR per 100 g | pack of 4: 0.22 SAR per 100 g | 0.34 SAR per 100 g |
| 1051441 | روبيان ( جمبري ) مغلف بالخبز الكبير 5 \* 1 كجم | الحمدانية 68.5 | the price does not tell | "روبيان ( جمبري ) مغلف بالخبز الكبير 1 كجم": 6.85 SAR per 100 g | pack of 5: 1.37 SAR per 100 g | 1.85 SAR per 100 g |
| 0048113 | زبادي يوناني سادة قليل الدسم ربطة 3 \* 160 جم | كيلو 14 9.95 | the price does not tell | "زبادي يوناني سادة قليل الدسم ربطة 160 جم": 6.22 SAR per 100 g | pack of 3: 2.07 SAR per 100 g | 2.08 SAR per 100 g |
| 0048102 | زبادي يوناني ندى توت الاسود غرض 3\*160 جرام | كيلو 14 9.95 | the price does not tell | "زبادي يوناني ندى توت الاسود غرض 160 جرام": 6.22 SAR per 100 g | pack of 3: 2.07 SAR per 100 g | 2.08 SAR per 100 g |
| 1051363 | زبدة نادك فويل 25 % خصم 3 \* 100 جم | كيلو 14 14.5 | the price does not tell | "زبدة نادك فويل 25 % خصم 100 جم" | pack of 3 |  |
| 1051362 | زبدة نادك فويل خصم 20 % خصم 2 \* 200 جم | المحاميد 20.75، كيلو 14 20.75 | the price does not tell | "زبدة نادك فويل خصم 20 % خصم 200 جم": 10.38 SAR per 100 g | pack of 2: 5.19 SAR per 100 g | 2.88 SAR per 100 g |
| 1060333 | زبدة نباتي صديق الخباز 4 \*5 كجم | المحاميد 57.75، كيلو 14 80، الحرازات 69.15 | the price does not tell | "زبدة نباتي صديق الخباز 5 كجم" | pack of 4 |  |
| 1080544 | زيت زيتون البرج 4 \* 4 لتر | المحاميد 98، كيلو 14 98 | the price does not tell | "زيت زيتون البرج 4 لتر" | pack of 4 |  |
| 1060012 | زيت نور دوارالشمس جالون 2 \* 9 لتر | المحاميد 110.5، كيلو 14 105، الحرازات 105 | the price does not tell | "زيت نور دوارالشمس جالون 9 لتر": 1.17 SAR per 100 ml | pack of 2: 0.58 SAR per 100 ml | 0.82 SAR per 100 ml |
| 1060185 | زيتون اخضر شرائح عمارة 4 \* 2000 جم | كيلو 14 52.32 | the price does not tell | "زيتون اخضر شرائح عمارة 2000 جم" | pack of 4 |  |
| 1082874 | زيتون اخضر كوبوليفا 300/320 اسباني 2 \* 5 كيلو | كيلو 14 124.6 | the price does not tell | "زيتون اخضر كوبوليفا 300/320 اسباني 5 كيلو": 2.49 SAR per 100 g | pack of 2: 1.25 SAR per 100 g | 1.62 SAR per 100 g |
| 0048965 | زيتون اخضر محشي اسباني 2\*5 كجم | كيلو 14 130 | the price does not tell | "زيتون اخضر محشي اسباني 5 كجم": 2.60 SAR per 100 g | pack of 2: 1.30 SAR per 100 g | 1.62 SAR per 100 g |
| 1081378 | زيتون اخضر مشوي عمارة 4 \* 3 كجم | كيلو 14 103.5 | the price does not tell | "زيتون اخضر مشوي عمارة 3 كجم": 3.45 SAR per 100 g | pack of 4: 0.86 SAR per 100 g | 1.62 SAR per 100 g |
| 1094833 | زيتون اسود اسباني حبة كبير تاباس 2\*5 ك | كيلو 14 90 | the price does not tell | "زيتون اسود اسباني حبة كبير تاباس 5 ك": 1.80 SAR per 100 g | pack of 2: 0.90 SAR per 100 g | 1.24 SAR per 100 g |
| 1080884 | زيتون اسود بدون عجوة اكورسا 2\*5 كيلو 280/320 | كيلو 14 118.6 | the price does not tell | "زيتون اسود بدون عجوة اكورسا 5 كيلو 280/320": 2.37 SAR per 100 g | pack of 2: 1.19 SAR per 100 g | 1.62 SAR per 100 g |
| 0047769 | زيتون اسود ديلوكس اكورسا 2 \* 5 ك 140 / 180 | كيلو 14 122.19 | the price does not tell | "زيتون اسود ديلوكس اكورسا 5 ك 140 / 180": 2.44 SAR per 100 g | pack of 2: 1.22 SAR per 100 g | 1.62 SAR per 100 g |
| 0052195 | سائل غسيل ملابس 4 \* 1800 مل | الحمدانية 56.5 | the price does not tell | "سائل غسيل ملابس 1800 مل": 3.14 SAR per 100 ml | pack of 4: 0.78 SAR per 100 ml | 0.83 SAR per 100 ml |
| 1011357 | سانيتا بامبي رقم 2 صغير 4 \* 19 حفاظة | المحاميد 12، الحرازات 11 | the price does not tell | "سانيتا بامبي رقم 2 صغير 19 حفاظة" | pack of 4 |  |
| 1050647 | ستيك الجبن اصابع الدجاج 5\*1000 جرام | الحمدانية 55.25 | the price does not tell | "ستيك الجبن اصابع الدجاج 1000 جرام": 5.53 SAR per 100 g | pack of 5: 1.10 SAR per 100 g | 1.85 SAR per 100 g |
| 1070798 | سفن دايز المراعي كروسان جامبو 4 \* 100 جم | كيلو 14 12، الحمدانية 11.75 | the price does not tell | "سفن دايز المراعي كروسان جامبو 100 جم": 11.75 SAR per 100 g | pack of 4: 2.94 SAR per 100 g | 3.64 SAR per 100 g |
| 1060086 | سمن شوكة وملعقة جالون 4 \* 4.5 كجم | المحاميد 79، الحرازات 80 | the price does not tell | "سمن شوكة وملعقة جالون 4.5 كجم" | pack of 4 |  |
| 1090637 | شاي الكبوس فرط كيس 2 \* 5 كجم | كيلو 14 145، الحمدانية 145، الحرازات 142 | the price does not tell | "شاي الكبوس فرط كيس 5 كجم": 2.84 SAR per 100 g | pack of 2: 1.42 SAR per 100 g | 0.35 SAR per 100 g |
| 0051829 | شاي الوزة 4 \* 2 كيلو جرام | الحرازات 114 | the price does not tell | "شاي الوزة 2 كيلو جرام": 5.70 SAR per 100 g | pack of 4: 1.43 SAR per 100 g | 1.00 SAR per 100 g |
| 1091243 | شاي الوزه 1200جم 400جم \* 3 \*12 باكت | الحرازات 13 | the price does not tell | "شاي الوزه 1200جم 400جم \* 12 باكت" | pack of 3 |  |
| 1090182 | شاي كتلي كيني 2 \* 5 كيلو | الحرازات 110 | the price does not tell | "شاي كتلي كيني 5 كيلو": 2.20 SAR per 100 g | pack of 2: 1.10 SAR per 100 g | 0.35 SAR per 100 g |
| 0049472 | شاي ليبتون كيس 2 \* 5 كجم | كيلو 14 115 | the price does not tell | "شاي ليبتون كيس 5 كجم": 2.30 SAR per 100 g | pack of 2: 1.15 SAR per 100 g | 0.35 SAR per 100 g |
| 0049501 | شاي هاي تي اسود 2 \* 5 كجم | كيلو 14 129 | the price does not tell | "شاي هاي تي اسود 5 كجم": 2.58 SAR per 100 g | pack of 2: 1.29 SAR per 100 g | 0.35 SAR per 100 g |
| 1032762 | شبية جبنة الصافي 2 \* 500 جم | المحاميد 24.96، الحرازات 22 | the price does not tell | "شبية جبنة الصافي 500 جم": 4.40 SAR per 100 g | pack of 2: 2.20 SAR per 100 g | 2.92 SAR per 100 g |
| 1030335 | شبيه جبنه موزريلا المستنير 4 \* 2.3 كجم | كيلو 14 58، الحمدانية 55.2، الحرازات 56 | the price does not tell | "شبيه جبنه موزريلا المستنير 2.3 كجم": 2.40 SAR per 100 g | pack of 4: 0.60 SAR per 100 g | 0.80 SAR per 100 g |
| 1010362 | صابون اريال اخضر 2 \* 7 كيلو | كيلو 14 85، الحرازات 77 | the price does not tell | "صابون اريال اخضر 7 كيلو": 1.10 SAR per 100 g | pack of 2: 0.55 SAR per 100 g | 0.62 SAR per 100 g |
| 1010292 | صابون اريال كيس اخضر 2 \* 9 كجم | كيلو 14 94، الحمدانية 98.5 | the price does not tell | "صابون اريال كيس اخضر 9 كجم": 1.04 SAR per 100 g | pack of 2: 0.52 SAR per 100 g | 0.62 SAR per 100 g |
| 1010316 | صابون اريال كيس ازرق 2 \* 9 كجم | المحاميد 94، كيلو 14 94، الحمدانية 94، الحرازات 94 | the price does not tell | "صابون اريال كيس ازرق 9 كجم": 1.04 SAR per 100 g | pack of 2: 0.52 SAR per 100 g | 0.62 SAR per 100 g |
| 1014432 | صابون اكسترا وايت اخضر 2 \* 5 كجم | المحاميد 32.5، كيلو 14 34.5 | the price does not tell | "صابون اكسترا وايت اخضر 5 كجم": 0.65 SAR per 100 g | pack of 2: 0.33 SAR per 100 g | 0.41 SAR per 100 g |
| 1013961 | صابون اكسترا وايت انتعاش الورد 2 \* 5 كجم | كيلو 14 32.5، الحمدانية 32.5، الحرازات 30 | the price does not tell | "صابون اكسترا وايت انتعاش الورد 5 كجم": 0.60 SAR per 100 g | pack of 2: 0.30 SAR per 100 g | 0.41 SAR per 100 g |
| 1010068 | صابون بودرة برسيل 2 \* 6.8 كجم | الحرازات 76.5 | the price does not tell | "صابون بودرة برسيل 6.8 كجم": 1.13 SAR per 100 g | pack of 2: 0.56 SAR per 100 g | 0.62 SAR per 100 g |
| 1010307 | صابون بونكس اكياس اخضر 3 \* 5 كيلو | الحرازات 54.95 | the price does not tell | "صابون بونكس اكياس اخضر 5 كيلو": 1.10 SAR per 100 g | pack of 3: 0.37 SAR per 100 g | 0.62 SAR per 100 g |
| 1010281 | صابون تايد اوتوماتيك اخضر 2 \* 9 كجم | كيلو 14 82.5، الحمدانية 83، الحرازات 82.5 | the price does not tell | "صابون تايد اوتوماتيك اخضر 9 كجم": 0.92 SAR per 100 g | pack of 2: 0.46 SAR per 100 g | 0.62 SAR per 100 g |
| 1010356 | صابون تايد عادي 3 \* 5 كيلو | المحاميد 54 | the price does not tell | "صابون تايد عادي 5 كيلو": 1.08 SAR per 100 g | pack of 3: 0.36 SAR per 100 g | 0.62 SAR per 100 g |
| 1010359 | صابون تايد عادي ازرق 2 \* 9 كيلو | المحاميد 82.5، كيلو 14 82.5، الحمدانية 83، الحرازات 82.5 | the price does not tell | "صابون تايد عادي ازرق 9 كيلو": 0.92 SAR per 100 g | pack of 2: 0.46 SAR per 100 g | 0.62 SAR per 100 g |
| 0043542 | صلصة رانش بيدر 4 \* 3.7 لتر | كيلو 14 50، الحمدانية 50، الحرازات 46 | the price does not tell | "صلصة رانش بيدر 3.7 لتر" | pack of 4 |  |
| 0051551 | صوف كناري 2 \* 80 جرام | الحرازات 5.75 | the price does not tell | "صوف كناري 80 جرام": 7.19 SAR per 100 g | pack of 2: 3.59 SAR per 100 g | 5.00 SAR per 100 g |
| 1081625 | عسل الشفاء قوارير طبيعي 4 \* 3 كيلو | كيلو 14 189 | the price does not tell | "عسل الشفاء قوارير طبيعي 3 كيلو": 6.30 SAR per 100 g | pack of 4: 1.57 SAR per 100 g | 1.62 SAR per 100 g |
| 1040704 | عصير بلومينج اناناس علب 4 \* 2 كجم | المحاميد 39.5، كيلو 14 39.5، الحرازات 39.5 | the price does not tell | "عصير بلومينج اناناس علب 2 كجم" | pack of 4 |  |
| 1041369 | عصير بلومينج برتقال علب 4 \* 2 كجم | المحاميد 39.5، الحرازات 39.5 | the price does not tell | "عصير بلومينج برتقال علب 2 كجم" | pack of 4 |  |
| 1041365 | عصير بلومينج فواكة استوائية علب 4 \* 2 كجم | كيلو 14 39.5، الحرازات 39.5 | the price does not tell | "عصير بلومينج فواكة استوائية علب 2 كجم" | pack of 4 |  |
| 1041370 | عصير بلومينج ليمون علب 4 \* 2 كجم | المحاميد 39.5، كيلو 14 39.5، الحمدانية 41، الحرازات 39.5 | the price does not tell | "عصير بلومينج ليمون علب 2 كجم" | pack of 4 |  |
| 1041372 | عصير بلومينج مانجو علب 4 \* 2 كجم | كيلو 14 39.5، الحرازات 39.5 | the price does not tell | "عصير بلومينج مانجو علب 2 كجم" | pack of 4 |  |
| 1071267 | فريرو روشية علب 24 تي \* 4 \* 300 جم | المحاميد 49.5، كيلو 14 49.5، الحمدانية 49.5 | the price does not tell | "فريرو روشية علب 24 تي \* 300 جم": 16.50 SAR per 100 g | pack of 4: 4.13 SAR per 100 g | 2.88 SAR per 100 g |
| 0044450 | فلادلفيا جبنة كريم 4\*500 جم سادة الاصلي | الحمدانية 45 | the price does not tell | "فلادلفيا جبنة كريم 500 جم سادة الاصلي" | pack of 4 |  |
| 0039261 | فوط بيبي لايف مقاس 5 ماكسي 4 \* 36 حبة | الحمدانية 45 | the price does not tell | "فوط بيبي لايف مقاس 5 ماكسي 36 حبة": 1.25 SAR per piece | pack of 4: 0.31 SAR per piece | 0.42 SAR per piece |
| 0052713 | فوط سوفي اليومية كلين اند بيور كبير 4\*114 فوط | كيلو 14 46.5 | the price does not tell | "فوط سوفي اليومية كلين اند بيور كبير 114 فوط": 0.41 SAR per piece | pack of 4: 0.10 SAR per piece | 0.067 SAR per piece |
| 1021496 | فوط يومية سوفي بزيت الزيتون عادي 5 \* 80 حبة | المحاميد 39.5، كيلو 14 36.5 | the price does not tell | "فوط يومية سوفي بزيت الزيتون عادي 80 حبة": 0.46 SAR per piece | pack of 5: 0.091 SAR per piece | 0.067 SAR per piece |
| 1014171 | فوط يومية سوفي كلين اند بيور غير معطر 5 \* 80 حبة | المحاميد 33، كيلو 14 34، الحمدانية 34.5، الحرازات 32 | the price does not tell | "فوط يومية سوفي كلين اند بيور غير معطر 80 حبة": 0.40 SAR per piece | pack of 5: 0.080 SAR per piece | 0.11 SAR per piece |
| 1011300 | فوط يومية سوفي كلين اند بيور منعش 5 \* 80 حبة | كيلو 14 34، الحمدانية 34.5 | the price does not tell | "فوط يومية سوفي كلين اند بيور منعش 80 حبة": 0.42 SAR per piece | pack of 5: 0.085 SAR per piece | 0.11 SAR per piece |
| 1015643 | فيري سائل بالليمون 2 \* 5 لتر | المحاميد 53.5 | the price does not tell | "فيري سائل بالليمون 5 لتر": 1.07 SAR per 100 ml | pack of 2: 0.53 SAR per 100 ml | 0.67 SAR per 100 ml |
| 0049333 | فينيش اقراص غسيل اطباق بولي 80 قرص 5\*835 جم | كيلو 14 46.51 | the price does not tell | "فينيش اقراص غسيل اطباق بولي 80 قرص 835 جم": 5.57 SAR per 100 g | pack of 5: 1.11 SAR per 100 g | 2.30 SAR per 100 g |
| 1030938 | قشطة طازجة الصافي كامل الدسم 2 \* 100 جم | المحاميد 7، كيلو 14 7، الحرازات 7 | the price does not tell | "قشطة طازجة الصافي كامل الدسم 100 جم": 7.00 SAR per 100 g | pack of 2: 3.50 SAR per 100 g | 4.00 SAR per 100 g |
| 1091373 | كبسولات قهوة نسكافية دولشي غوستو 3 \* 100.8 جم | كيلو 14 28 | the price does not tell | "كبسولات قهوة نسكافية دولشي غوستو 100.8 جم": 27.78 SAR per 100 g | pack of 3: 9.26 SAR per 100 g | 14.00 SAR per 100 g |
| 1091375 | كبسولات قهوة نسكافية دولشي غوستو 3 \* 187.2 جم | كيلو 14 28 | the price does not tell | "كبسولات قهوة نسكافية دولشي غوستو 187.2 جم": 14.96 SAR per 100 g | pack of 3: 4.99 SAR per 100 g | 5.26 SAR per 100 g |
| 1071571 | كورن فليكس كونتري نستله 5 \* 1 كجم | المحاميد 43، كيلو 14 44، الحمدانية 44، الحرازات 42.5 | the price does not tell | "كورن فليكس كونتري نستله 1 كجم": 4.25 SAR per 100 g | pack of 5: 0.85 SAR per 100 g | 1.06 SAR per 100 g |
| 1030905 | لبنة المراعي فاخر 3 \* 180 جم | المحاميد 14، كيلو 14 14، الحمدانية 13.5، الحرازات 14 | the price does not tell | "لبنة المراعي فاخر 180 جم": 7.50 SAR per 100 g | pack of 3: 2.50 SAR per 100 g | 3.61 SAR per 100 g |
| 1031016 | لبنة برايد سطل 4 \* 2.75 كجم | المحاميد 46، كيلو 14 54، الحمدانية 46، الحرازات 48 | the price does not tell | "لبنة برايد سطل 2.75 كجم": 1.67 SAR per 100 g | pack of 4: 0.42 SAR per 100 g | 0.80 SAR per 100 g |
| 0048964 | لبنة بلدي 4\*2.750 كجم | كيلو 14 44.63 | the price does not tell | "لبنة بلدي 2.750 كجم": 1.62 SAR per 100 g | pack of 4: 0.41 SAR per 100 g | 0.80 SAR per 100 g |
| 1030838 | لبنة تركي داري 4 \* 2750 جرام | كيلو 14 56، الحمدانية 56، الحرازات 58 | the price does not tell | "لبنة تركي داري 2750 جرام": 2.04 SAR per 100 g | pack of 4: 0.51 SAR per 100 g | 0.80 SAR per 100 g |
| 0049939 | لبنة تركية ديلي 4\*2.75 كجم | كيلو 14 53.19 | the price does not tell | "لبنة تركية ديلي 2.75 كجم": 1.93 SAR per 100 g | pack of 4: 0.48 SAR per 100 g | 0.80 SAR per 100 g |
| 0052317 | لبنة ندي يونانية 2\*410 جم | كيلو 14 19.5 | the price does not tell | "لبنة ندي يونانية 410 جم": 4.76 SAR per 100 g | pack of 2: 2.38 SAR per 100 g | 3.14 SAR per 100 g |
| 0042655 | مارجرين صديق الخباز للمعجنات والكرواسان 4 \* 5 كجم | كيلو 14 80، الحرازات 70.72 | the price does not tell | "مارجرين صديق الخباز للمعجنات والكرواسان 5 كجم" | pack of 4 |  |
| 0043813 | مايونيز بيدر 4 \* 3.78 مل | الحمدانية 33.5، الحرازات 33.5 | the price does not tell | "مايونيز بيدر 3.78 مل" | pack of 4 |  |
| 0048332 | مايونيز حياة جوالين 4 \* 3.78 لتر | الحرازات 25 | the price does not tell | "مايونيز حياة جوالين 3.78 لتر" | pack of 4 |  |
| 0052425 | مايونيز ماما جوالين 4 \* 3.7 لتر | الحرازات 24 | the price does not tell | "مايونيز ماما جوالين 3.7 لتر" | pack of 4 |  |
| 1050812 | مرتديلا بقري امريكانا 2\*5 كيلو | المحاميد 155، الحرازات 134.34 | the price does not tell | "مرتديلا بقري امريكانا 5 كيلو": 2.69 SAR per 100 g | pack of 2: 1.34 SAR per 100 g | 1.89 SAR per 100 g |
| 0038666 | مرتديلا بقري بالزيتون امريكانا 2 \* 5 كجم | الحرازات 200 | the price does not tell | "مرتديلا بقري بالزيتون امريكانا 5 كجم": 4.00 SAR per 100 g | pack of 2: 2.00 SAR per 100 g | 1.89 SAR per 100 g |
| 0038665 | مرتديلا بقري بالفلفل الاسود امريكانا 2 \* 5 كجم | الحرازات 200 | the price does not tell | "مرتديلا بقري بالفلفل الاسود امريكانا 5 كجم": 4.00 SAR per 100 g | pack of 2: 2.00 SAR per 100 g | 1.89 SAR per 100 g |
| 1052890-2 | مرتديلا دجاج سادة نجم الطيب 4 \*2.5 كج | المحاميد 104.65 | the price does not tell | "مرتديلا دجاج سادة نجم الطيب 2.5 كج": 4.19 SAR per 100 g | pack of 4: 1.05 SAR per 100 g | 1.89 SAR per 100 g |
| 1015790 | مطهر برسيل جل لافندر 3 \* 4.8 لتر | الحمدانية 68 | the price does not tell | "مطهر برسيل جل لافندر 4.8 لتر": 1.42 SAR per 100 ml | pack of 3: 0.47 SAR per 100 ml | 0.67 SAR per 100 ml |
| 1015296 | مطهر ديتول سائل 3 \* 4 لتر | المحاميد 95، الحمدانية 103، الحرازات 98 | the price does not tell | "مطهر ديتول سائل 4 لتر": 2.38 SAR per 100 ml | pack of 3: 0.79 SAR per 100 ml | 0.67 SAR per 100 ml |
| 0041158 | مكدوس باذنجان نصية بونكا 2 \* 7 كجم | الحرازات 142 | the price does not tell | "مكدوس باذنجان نصية بونكا 7 كجم": 2.03 SAR per 100 g | pack of 2: 1.01 SAR per 100 g | 1.20 SAR per 100 g |
| 0052479 | مكدوس سوري ابن الخليج 2\*7 كجم | كيلو 14 135 | the price does not tell | "مكدوس سوري ابن الخليج 7 كجم": 1.93 SAR per 100 g | pack of 2: 0.96 SAR per 100 g | 1.20 SAR per 100 g |
| 0048984 | مكدوس سوري شهرزاد 2\*7 كجم | كيلو 14 138.29 | the price does not tell | "مكدوس سوري شهرزاد 7 كجم": 1.98 SAR per 100 g | pack of 2: 0.99 SAR per 100 g | 1.20 SAR per 100 g |
| 1013730 | مناديل بيبي جوي معطرة مبللة سميكة 2 \* 40 منديل | المحاميد 34، كيلو 14 34، الحمدانية 30.95 | the price does not tell | "مناديل بيبي جوي معطرة مبللة سميكة 40 منديل": 0.77 SAR per piece | pack of 2: 0.39 SAR per piece | 0.42 SAR per piece |
| 0051071 | مناديل قوفي الطويلة ناعمة 5\*2000 منديل | كيلو 14 25، الحمدانية 24 | the price does not tell | "مناديل قوفي الطويلة ناعمة 2000 منديل": 0.012 SAR per piece | pack of 5: 0.0024 SAR per piece | 0.0040 SAR per piece |
| 1040018 | مياة نوفا جوالين 2 \* 12 لتر | المحاميد 10، كيلو 14 10، الحمدانية 10، الحرازات 10 | the price does not tell | "مياة نوفا جوالين 12 لتر": 0.083 SAR per 100 ml | pack of 2: 0.042 SAR per 100 ml | 0.036 SAR per 100 ml |
| 1091452 | ميو مكس اكل بسس صغار مشكل 4 \* 1.43 ك | الحمدانية 41 | the price does not tell | "ميو مكس اكل بسس صغار مشكل 1.43 ك": 2.87 SAR per 100 g | pack of 4: 0.72 SAR per 100 g | 1.05 SAR per 100 g |
| 1091016 | نستلة نسكافية كلاسيك 3 \* 1 اكياس 10 \* 30 \* 20 جم | كيلو 14 31 | the price does not tell | "نستلة نسكافية كلاسيك 1 اكياس 10 \* 30 \* 20 جم" | pack of 3 |  |
| 1091287 | نسكافية نستلة 3 \* 1 كيس 10 \* 50 \* 20 جم | المحاميد 1.5، كيلو 14 2، الحرازات 1.5 | the price does not tell | "نسكافية نستلة 1 كيس 10 \* 50 \* 20 جم" | pack of 3 |  |

## 2. Hidden until the family checks them: 207 products

These products are hidden on the site. An owner answers in the control panel (Products, then Price review): correct, hide, or fix the name. Or, when the family confirms a price, Ahmed adds the id to `data/checked-prices.json` (or corrects it in the POS) and runs `npm run products`.

### Same name, clearly different prices in one branch: 74

Two or more products with the same name (without the carton count) in one branch, one at least 1.5 times the price of the other. Probably one product entered twice.

| Id | Name in the POS | Category | Price in each branch (SAR, with VAT) |
| --- | --- | --- | --- |
| 1021377 | اكياس نفايات بيبو 10 \* 30 جالون | ورقيات وبلاستيك | الحمدانية 16، الحرازات 15 |
| 1021321 | اكياس نفايات بيبو 20 \* 30 جالون | ورقيات وبلاستيك | الحرازات 5.75 |
| 1020608 | العاب اطفال | ألعاب وأدوات مكتبية | المحاميد 13.68، الحمدانية 7.5 |
| 0014026 | العاب اطفال | ألعاب وأدوات مكتبية | الحمدانية 7.5 |
| 0052680 | العاب اطفال | ألعاب وأدوات مكتبية | الحمدانية 5 |
| 0050428 | ايس كريم اسكيماك كلاسيك شوكولاتة 24\*100 مل | مجمدات | المحاميد 1.5، كيلو 14 1.5، الحرازات 1 |
| 1050725 | ايس كريم اسكيماك كلاسيك شوكولاتة 24 \* 100 مل | مجمدات | كيلو 14 1، الحرازات 1 |
| 0045073 | بالون اليوم الوطني | هدايا ومستلزمات الحفلات | كيلو 14 25، الحمدانية 2.5 |
| 0052233 | بالون اليوم الوطني | ألعاب وأدوات مكتبية | كيلو 14 3 |
| 0045068 | بسكويت اوريو شوكولاتة 6 \* 24 \* 36.8 جم | حلويات وسناكس | الحمدانية 24.5، الحرازات 25.5 |
| 0045066 | بسكويت اوريو شوكولاتة 12 \* 12 \* 36.8 جم | حلويات وسناكس | المحاميد 1.5، كيلو 14 1.5، الحرازات 1.5 |
| 1030589 | جبنة كرافت سائلة كاسات 6 \* 2 \* 480 جم | ألبان وأجبان | المحاميد 35، كيلو 14 35.5، الحمدانية 37، الحرازات 35.5 |
| 1030391 | جبنة كرافت سائلة كاسات 12 \* 480 جم | ألبان وأجبان | المحاميد 17.5 |
| 1030468 | جبنة كرافت علب صغير ابو مفتاح 72 \* 50 جم | ألبان وأجبان | كيلو 14 3 |
| 0044902 | جبنة كرافت علب صغير ابو مفتاح 9 \* 8 \* 50 جم | ألبان وأجبان | كيلو 14 26.5، الحرازات 26.5 |
| 0052938 | ذرة حلوة جلوريا 3\*8\*160 جم | معلبات وصلصات | كيلو 14 7.5 |
| 0052937 | ذرة حلوة جلوريا 24\*160 جم | معلبات وصلصات | كيلو 14 2.75، الحرازات 2.75 |
| 0044618 | روائح حمام منوع | منظفات ومستلزمات المنزل | الحرازات 2.5 |
| 0045511 | روائح حمام منوع | منظفات ومستلزمات المنزل | الحرازات 5.75 |
| 1020739 | رول طبالي تغليف 300 متر | ورقيات وبلاستيك | الحرازات 120.75 |
| 1012358 | رول طبالي تغليف 4 \* 300 متر | منظفات ومستلزمات المنزل | كيلو 14 20، الحرازات 20 |
| 1032397 | زبادي المراعي قليل الدسم 60 \* 170 جم | ألبان وأجبان | كيلو 14 2 |
| 1030959 | زبادي المراعي قليل الدسم 6 \* 170جم | ألبان وأجبان | المحاميد 12، كيلو 14 12، الحمدانية 12، الحرازات 12 |
| 1030958 | زبادي المراعي كامل الدسم 6 \* 170 جم | ألبان وأجبان | المحاميد 12، كيلو 14 12، الحمدانية 11.96، الحرازات 12 |
| 1030928 | زبادي المراعي كامل الدسم 60 \* 170 جم | ألبان وأجبان | كيلو 14 2، الحمدانية 2 |
| 9523404 | زيت اللوز المر معاصر البركة 12\*125جم | زيوت وسمن | المحاميد 15، الحرازات 10 |
| 1100008 | زيت اللوز المر معاصر البركة 12\*125جم | عطارة: بهارات ومكسرات وأعشاب | المحاميد 10 |
| 0049544 | زيت زيتون جوفال بكر ممتاز علب 20\*500 مل | زيوت وسمن | كيلو 14 25 |
| 0049449 | زيت زيتون جوفال بكر ممتاز علب 12\*500 مل | زيوت وسمن | كيلو 14 44 |
| 1081543 | زيتون حب اخضر اكورسا علب 12 \* 200 جم | معلبات وصلصات | المحاميد 4، كيلو 14 4، الحمدانية 3.75، الحرازات 4 |
| 1081542 | زيتون حب اخضر اكورسا علب 24 \* 200 جم | معلبات وصلصات | كيلو 14 7 |
| 0042451 | سفرة الباشا بريميوم مخملية حريرية 100\* 110 \* 10رول | ورقيات وبلاستيك | المحاميد 6، كيلو 14 6، الحمدانية 6، الحرازات 6 |
| 1011356 | سفرة الباشا بريميوم مخملية حريرية 100\* 120 \* 10رول | ورقيات وبلاستيك | المحاميد 11.5، كيلو 14 11.5، الحمدانية 11.5، الحرازات 14 |
| 1040561 | سن توب توت مشكل صغير 30 \* 125 مل | مشروبات ومياه | المحاميد 1، كيلو 14 1، الحرازات 1 |
| 1041382 | سن توب توت مشكل صغير 18 \* 125 مل | مشروبات ومياه | كيلو 14 16.95، الحمدانية 16.95 |
| 1032353 | شبية جبنة سائلة نادك ازرق كاسات 3 \* 2 \* 900 جم | ألبان وأجبان | كيلو 14 39.5، الحمدانية 39 |
| 1030375 | شبية جبنة سائلة نادك ازرق كاسات 6 \* 900 جم | ألبان وأجبان | الحمدانية 21.95، الحرازات 21.95 |
| 0043741 | شريط لاصق رصاصي 46 مم \* 10 ياردة \* 24 رول | ورقيات وبلاستيك | كيلو 14 2.5، الحمدانية 3 |
| 0046342 | شريط لاصق رصاصي 46 مم \* 20 ياردة \* 24 رول | ورقيات وبلاستيك | كيلو 14 5 |
| 0049655 | صابون لكسي 72\*4\*70 جم | مستلزمات الأطفال | المحاميد 2، كيلو 14 2 |
| 99566913-2 | صابون لكسي 48 \* 70 جم | مستلزمات الأطفال | المحاميد 4، الحمدانية 4 |
| 9956691 | صابون لكسي 48 \* 70 جم | مستلزمات الأطفال | كيلو 14 4 |
| 0049344 | علب اجبان الاذواق العالية 800\*250 حبة | ورقيات وبلاستيك | كيلو 14 81.94 |
| 0049345 | علب اجبان الاذواق العالية 250\*250 حبة | ورقيات وبلاستيك | كيلو 14 53.82 |
| 0045687 | فوط سوفي بزيت الزيتون اليومية 5 \* 72 \* 190 مم | عناية شخصية وتجميل | كيلو 14 44 |
| 0045685 | فوط سوفي بزيت الزيتون اليومية 5 \* 76 \* 175 مم | عناية شخصية وتجميل | كيلو 14 44 |
| 0045686 | فوط سوفي بزيت الزيتون اليومية 8 \* 36 \* 190 مم | عناية شخصية وتجميل | المحاميد 19، كيلو 14 24، الحمدانية 24.5، الحرازات 24 |
| 0045684 | فوط سوفي بزيت الزيتون اليومية 8 \* 38 \* 175 مم | عناية شخصية وتجميل | كيلو 14 24، الحمدانية 24.5، الحرازات 24 |
| 0044948 | قصديرسانيتا عبوة اقتصادية 6 رول \* 300 مم \* 85 متر | ورقيات وبلاستيك | المحاميد 26، الحمدانية 28 |
| 1021102 | قصديرسانيتا عبوة اقتصادية 6 رول \* 450 مم \* 85 متر | ورقيات وبلاستيك | كيلو 14 59، الحمدانية 65، الحرازات 60 |
| 1013519 | قطن اعواد اذن ام فنتي 12 \* 100 حبة | عناية شخصية وتجميل | المحاميد 2.5، كيلو 14 2.5، الحمدانية 1.95 |
| 1013271 | قطن اعواد اذن ام فنتي 12 \* 100 حبة | عناية شخصية وتجميل | كيلو 14 2.5، الحمدانية 3، الحرازات 2.5 |
| 1014815 | كريم شعر فاتيكا جوز الهند الاستوائي 12 \* 140 مل | عناية شخصية وتجميل | الحمدانية 5.75 |
| 1013165 | كريم شعر فاتيكا جوز الهند الاستوائي 2 \* 140 مل | عناية شخصية وتجميل | الحمدانية 10.5، الحرازات 12.5 |
| 0044112 | كريم كراميل المراعي 6 \* 100 جم | حلويات وسناكس | المحاميد 9.5، كيلو 14 10 |
| 1030761 | كريم كراميل المراعي 100 جم | ألبان وأجبان | كيلو 14 1.5، الحمدانية 1.5 |
| 0043449 | مشروب جيمي حمضيات 30 \* 240 مل | مشروبات ومياه | المحاميد 1.5، كيلو 14 1.5، الحمدانية 1.5، الحرازات 1 |
| 0040548 | مشروب جيمي حمضيات 30 \* 240 مل | مشروبات ومياه | الحمدانية 1 |
| 0040680 | مناديل جرينتس 5 \* 10 \* 200 منديل | ورقيات وبلاستيك | كيلو 14 12، الحمدانية 10.5، الحرازات 12 |
| 0040678 | مناديل جرينتس 6 \* 5 \* 200 منديل | ورقيات وبلاستيك | كيلو 14 1.5، الحمدانية 1.5، الحرازات 1.5 |
| 1021555 | مناديل ساندي شيت 8 \* 10 \* 150 منديل مفرد | ورقيات وبلاستيك | المحاميد 1، كيلو 14 1، الحمدانية 1 |
| 0042742 | مناديل ساندي شيت 5 \* 18 \* 150 منديل مفرد | ورقيات وبلاستيك | المحاميد 16، كيلو 14 15.95، الحمدانية 16 |
| 0046633 | مياة سمايا 40 \* 330 مل | مشروبات ومياه | المحاميد 0.5، كيلو 14 0.5 |
| 0045764 | مياة سمايا 20 \* 330 مل | مشروبات ومياه | كيلو 14 5، الحرازات 5 |
| 0048053 | ندى زبادي يوناني سادة ك الدسم 6 \* 160 جم | ألبان وأجبان | كيلو 14 17.5 |
| 1032380 | ندى زبادي يوناني سادة ك الدسم 160 جم | ألبان وأجبان | كيلو 14 6 |
| 0051579 | وصلة قماش ماركة | أدوات كهربائية وخردوات | كيلو 14 11.5، الحمدانية 8، الحرازات 10 |
| 0052004 | وصلة قماش ماركة | أدوات كهربائية وخردوات | الحمدانية 17.5 |
| 0052005 | وصلة قماش ماركة | أدوات كهربائية وخردوات | الحمدانية 11.5 |
| 1070015 | ويفر مينو مربع نوغات 12 \* 30 \* 38 جرام | حلويات وسناكس | المحاميد 1.1، كيلو 14 1، الحمدانية 1.15 |
| 0051406 | ويفر مينو مربع نوغات 8 \* 30 \* 38 جرام | حلويات وسناكس | المحاميد 1.5، كيلو 14 1.5، الحرازات 1.5 |
| 0051407 | ويفر مينو مربع نوغات 24 \* 38 جرام | حلويات وسناكس | كيلو 14 1.5 |
| 1071080 | ويفر وافل الكراميل غندور 12 \* 24 \* 28 جم | حلويات وسناكس | المحاميد 1، كيلو 14 1، الحمدانية 1.15، الحرازات 1 |
| 0051641 | ويفر وافل الكراميل غندور 12 \* 28 جم | حلويات وسناكس | كيلو 14 11 |

### Very different prices between branches: 19

The same product costs three times as much or more in one branch as in another.

| Id | Name in the POS | Category | Price in each branch (SAR, with VAT) |
| --- | --- | --- | --- |
| 0045073 | بالون اليوم الوطني | هدايا ومستلزمات الحفلات | كيلو 14 25، الحمدانية 2.5 |
| 1070760 | بسكويت ماري تيفاني 10 + 2 \* 6 \* 960 جم | حلويات وسناكس | المحاميد 1.25، كيلو 14 1.25، الحمدانية 1، الحرازات 3.75 |
| 9525986 | تمر سكري علبة 500 جم | عطارة: بهارات ومكسرات وأعشاب | الحمدانية 55، الحرازات 3 |
| 0052383 | جاروف بفرشة بالعصاء تمة شد 12 | منظفات ومستلزمات المنزل | المحاميد 17، كيلو 14 18، الحمدانية 16.5، الحرازات 180 |
| 1022025 | حجر قلم جي تي سي شد 12 صغير | أدوات كهربائية وخردوات | المحاميد 1، كيلو 14 5.5، الحرازات 2 |
| 0048671 | حلاوة قهوة 12 \* 180 حبة | حلويات وسناكس | المحاميد 0.15، كيلو 14 0.5، الحرازات 0.2 |
| 0018670 | حماية مقيض الباب 2 قطعة 2455 | أواني ومستلزمات منزلية | الحمدانية 1.75، الحرازات 5.75 |
| 0045044 | دفتر عربي مربعات 40 ورقة كناري | ورقيات وبلاستيك | كيلو 14 5.75، الحرازات 1.5 |
| 1021665 | زنابيل 15\* 1500 نسيم | ورقيات وبلاستيك | الحمدانية 7.6، الحرازات 2 |
| 0047702 | سيتي كافية قهوة اورجنال علبة 24 \* 24 \* 2 جم | مستلزمات الأطفال | المحاميد 0.65، كيلو 14 2 |
| 0047703 | سيتي كافية قهوة جولد علبة 24 \* 24 \* 2 جم | مستلزمات الأطفال | المحاميد 0.61، كيلو 14 2 |
| 054988 | شطرطون كهرباء اصلي ملون - 3775 | ورقيات وبلاستيك | المحاميد 1، كيلو 14 5.75 |
| 1020176 | طقم شراب متنوع كل / مقاسات | ملابس ومفروشات | كيلو 14 5.75، الحمدانية 18، الحرازات 5.75 |
| 0039623 | غاز اسماكو عولب | أواني ومستلزمات منزلية | المحاميد 5، كيلو 14 16.5، الحرازات 14.88 |
| 0014692 | فيش 2 مخرج ثلاثي - 82032 | هدايا ومستلزمات الحفلات | كيلو 14 4.25، الحرازات 14 |
| 0050014 | مرقة دجاج لمسة 24\*24 جم | عطارة: بهارات ومكسرات وأعشاب | المحاميد 0.25، الحمدانية 0.75، الحرازات 0.5 |
| 8050129 | مساحة ارضيات سوبر ستيل في تو 45 سم | أواني ومستلزمات منزلية | المحاميد 11.5، كيلو 14 18، الحمدانية 5.75، الحرازات 11.5 |
| 1100295 | معجون تمر 3 \* 5 كيلو | عطارة: بهارات ومكسرات وأعشاب | المحاميد 17.25، كيلو 14 57.5، الحمدانية 42.17، الحرازات 22.8 |
| 1100425 | هيل امريكي الصقر رقم 1 / 5 كجم | عطارة: بهارات ومكسرات وأعشاب | كيلو 14 236، الحرازات 20 |

### Very high prices: 116

At least 100 SAR, and ten times or more the usual price of products with the same first word in the same category.

| Id | Name in the POS | Category | Price in each branch (SAR, with VAT) |
| --- | --- | --- | --- |
| 1022032 | اكياس تسويق باله 20 كيلو | ورقيات وبلاستيك | كيلو 14 149.5، الحرازات 149.5 |
| 0040350 | اكياس نايلون التوحيد مقاس 10 | ورقيات وبلاستيك | كيلو 14 155.6، الحمدانية 194.35 |
| 0040349 | اكياس نايلون التوحيد مقاس 6 | ورقيات وبلاستيك | كيلو 14 172.5، الحمدانية 186.3 |
| 0040730 | اكياس نايلون الغامدي رقم - 10 - 12 - 24 | ورقيات وبلاستيك | كيلو 14 207، الحرازات 207 |
| 0049030 | اكياس نايلون الغامدي رقم 22 20 كجم | ورقيات وبلاستيك | كيلو 14 202.69، الحمدانية 140 |
| 0041241 | اكياس نايلون الغامدي رقم 6 - 8 - 5 -18 | ورقيات وبلاستيك | كيلو 14 220، الحرازات 202.4 |
| 0049031 | اكياس نايلون الغامدي مقاس 15 20 كجم | ورقيات وبلاستيك | كيلو 14 202.69 |
| 9953667 | اكياس نايلون رقم 6 | ورقيات وبلاستيك | الحمدانية 214.51 |
| 0052775 | بخاخ سينما رول بنكهة الحبحب | منظفات ومستلزمات المنزل | كيلو 14 330.62 |
| 0042857 | بصل مقلي 9 كجم | عطارة: بهارات ومكسرات وأعشاب | الحرازات 151.8 |
| 0049849 | بهارات ابا الخيل رقم 2 10 كجم | عطارة: بهارات ومكسرات وأعشاب | كيلو 14 173.58 |
| 0051719 | بيض مخبز كبير | معلبات وصلصات | كيلو 14 178.25 |
| 0028547 | تمر هندي تايلندي 15 ك - 150 جم | عطارة: بهارات ومكسرات وأعشاب | الحمدانية 115، الحرازات 115 |
| 1032627 | جبنة المراعي برو 16كجم | ألبان وأجبان | كيلو 14 195.5، الحمدانية 195 |
| 1030456 | جبنة انكور فيتا تنك 16 كجم | ألبان وأجبان | المحاميد 207، كيلو 14 207، الحمدانية 207 |
| 0042624 | جبنة بيضاء انكور 16 كجم | ألبان وأجبان | كيلو 14 193.55، الحرازات 193.55 |
| 1030622 | جبنة بيضاء تنك داري 16 كيلو | ألبان وأجبان | المحاميد 225، كيلو 14 190 |
| 0042718 | جبنة بيضاء دنماركية ديلي 16 كجم | ألبان وأجبان | كيلو 14 191.82، الحمدانية 191.82 |
| 0048963 | جبنة بيضاء فالكون 16 كجم | ألبان وأجبان | كيلو 14 179.69 |
| 1031268 | جبنة فيتا المراعي تنك 16 كيلو | ألبان وأجبان | المحاميد 192، كيلو 14 210، الحمدانية 182، الحرازات 195 |
| 0040543 | جبنة فيتا بيضاء دنماركي كومبي جولدن هوب 16 كجم | ألبان وأجبان | المحاميد 120، كيلو 14 190، الحمدانية 220 |
| 0049928 | جبنة قليل الدسم الاصل الطيب عمارة 10 كجم | ألبان وأجبان | كيلو 14 193.2 |
| 1032262 | جبنة ملح خفيف الاصل الطيب عمارة 10 كجم | ألبان وأجبان | كيلو 14 224.82 |
| 1030504 | جبنة موزريلا بلوك سنيورا 4 \* 2.3 كجم | ألبان وأجبان | كيلو 14 241.5 |
| 0044136 | جبنة هولندي خيرات الوادي 16 تنك | ألبان وأجبان | المحاميد 172.5، كيلو 14 172.5، الحمدانية 172.5، الحرازات 172.5 |
| 0047269 | حبيبات بسكويت (لوتس مطحون) THE CHEF O-2 تبعئة ك 12 | مشروبات ومياه | كيلو 14 227.7 |
| 1081276 | حلاوة الجميل فستق 15 كجم | معلبات وصلصات | كيلو 14 250، الحمدانية 234 |
| 0041229 | حلاوة شعر سادة / فراولة 10 كجم | حلويات وسناكس | كيلو 14 158.12 |
| 0052847 | حلاوة طحينية بالفستق طيبا 14 كيلو | معلبات وصلصات | الحرازات 267 |
| 1030069 | حليب الطائي بودرة 10 كيلو | ألبان وأجبان | الحرازات 315 |
| 0042025 | حليب بودرة البقرتين كيس 25 كجم | ألبان وأجبان | كيلو 14 253، الحمدانية 289.8 |
| 1032622 | حليب بودرة السهم كيس 25 كجم | ألبان وأجبان | الحمدانية 276 |
| 0044238 | حليب بودرة فوري سما 25 كجم | ألبان وأجبان | كيلو 14 270 |
| 0049737 | حليب بودرة فونترا 25 كجم | ألبان وأجبان | كيلو 14 250 |
| 0051195 | حليب بودرة مجفف بركة 25 كجم | ألبان وأجبان | كيلو 14 301.87 |
| 0047694 | حليب دنا بودرة كيس 10 كجم | ألبان وأجبان | كيلو 14 170، الحرازات 175 |
| 0041662 | حليب نيدو ون بلس بالعسل 3 \* 2 \* 1800 جم | ألبان وأجبان | كيلو 14 123 |
| 1082870 | خميرة نور مايا 9 ك | معلبات وصلصات | كيلو 14 143.75، الحمدانية 151.8، الحرازات 140.16 |
| 0045030 | دلة الضيافة ذهبي مقاس 26 - 396096 | أواني ومستلزمات منزلية | المحاميد 149 |
| 0041080 | رول باركود حراري بصمات رول 60 \* 40 شد 50 رول | ورقيات وبلاستيك | كيلو 14 345، الحمدانية 450، الحرازات 345 |
| 1020739 | رول طبالي تغليف 300 متر | ورقيات وبلاستيك | الحرازات 120.75 |
| 0039711 | رول كاشير حراري سادة 48 \* 80 \* 80 | ورقيات وبلاستيك | المحاميد 238.05 |
| 0047977 | رول كاشير خام ماليزي 80\*80 \* 50 | ورقيات وبلاستيك | كيلو 14 198.37 |
| 0052653 | زبدية اسكريم شفاف 1111 | أواني ومستلزمات منزلية | كيلو 14 290.95 |
| 0049967 | زيت زيتون اطيالب البوادي 4 \* 4 لتر | زيوت وسمن | الحمدانية 192.5 |
| 1060132 | زيت زيتون الجوف جالون 4 \* 4 لتر | زيوت وسمن | الحرازات 199 |
| 0049637 | زيت زيتون الريف 10 لتر | زيوت وسمن | الحمدانية 450 |
| 0047778 | زيت زيتون المليون شجرة الجوف عضوي 4 \* 4 لتر | زيوت وسمن | المحاميد 200، كيلو 14 190، الحرازات 190 |
| 1060493 | زيت زيتون اوليفن 10 لتر مزيج بكر ممتاز ومكرر | زيوت وسمن | الحمدانية 248 |
| 0039114 | زيت زيتون بركة تنك 10 لتر | زيوت وسمن | الحمدانية 228 |
| 0049168 | زيت زيتون بكر فايف ستار 10 لتر | زيوت وسمن | المحاميد 253، الحرازات 295 |
| 1060167 | زيت زيتون نادك عضوي 4 \* 4 لتر | زيوت وسمن | المحاميد 248، كيلو 14 269 |
| 0047838 | زيتون اخضر اسباني بوستوليفا 240/260 2 \* 5 كجم | معلبات وصلصات | الحرازات 140 |
| 0049612 | زيتون اخضر بشلوني بالشطة مغربي 10 كجم | معلبات وصلصات | الحمدانية 246.67 |
| 0047837 | زيتون اسود اسباني بوستوليفا 240/260 2 \* 5 كجم | معلبات وصلصات | الحرازات 140 |
| 1082956 | زيتون اسود كوبوليفا رقم 180/160 شد 2 \* 5 كجم | معلبات وصلصات | كيلو 14 153.18 |
| 0049611 | زيتون الريف اخضر مشوي 9 كجم | معلبات وصلصات | الحمدانية 299 |
| 0049608 | زيتون كالاماتا يوناني 10 كجم | معلبات وصلصات | الحمدانية 373.75 |
| 1095102 | زيتون مغربي اخضر بالحامض الريف 10كلغ | معلبات وصلصات | كيلو 14 230، الحمدانية 208.72 |
| 1090007 | سكر سعودي خشن 50 كجم | شاي وقهوة وحبوب | المحاميد 165، كيلو 14 161، الحرازات 148 |
| 1090006 | سكر سعودي ناعم 50 كجم | شاي وقهوة وحبوب | المحاميد 149.5، الحمدانية 144 |
| 0048075 | شاي صفا فود 9 كجم | شاي وقهوة وحبوب | كيلو 14 162 |
| 0044138 | شبية جبنة اسكندراني حار بالفلفل الوادي لاند 10 كجم | ألبان وأجبان | الحرازات 124.2 |
| 0032565 | شبية جبنة فيتا السعودية 16 كجم | ألبان وأجبان | الحمدانية 300 |
| 1032537 | شبية جبنة مراعي الوطن ملح خفيف كامل الدسم 9 كجم | ألبان وأجبان | كيلو 14 149.5، الحمدانية 149.5 |
| 1030193 | شبية جبنة هنجاري ماريتا دبل كريم 16 كجم | ألبان وأجبان | المحاميد 240، كيلو 14 240، الحمدانية 240 |
| 0032180 | شطة احمر مطحون 15 كجم | معلبات وصلصات | الحرازات 189.98 |
| 1082333 | شطة اردني حار 15 كجم | معلبات وصلصات | كيلو 14 185.15 |
| 0041202 | شطة اردني حار 15 كجم | معلبات وصلصات | كيلو 14 179.4 |
| 1071136 | شوكولاتة سائلة نوتيلا سطل 2 \* 3 كيلو | حلويات وسناكس | الحرازات 134 |
| 1015438 | صابون اكسترا وايت اخضر 25 كجم | عناية شخصية وتجميل | الحرازات 124 |
| 1010270 | صابون اكسترا وايت ازرق 25 كجم | عناية شخصية وتجميل | المحاميد 125، كيلو 14 115، الحمدانية 115 |
| 0049728 | صحن بلاستيك ذهبي مجدول 24 سم 10 كجم | أواني ومستلزمات منزلية | كيلو 14 143.75 |
| 0049727 | صحن بلاستيك ذهبي مجدول مقاس 22 سم 10 كجم | أواني ومستلزمات منزلية | كيلو 14 143.75 |
| 0049730 | صحن بلاستيك مجدول 33 سم | أواني ومستلزمات منزلية | كيلو 14 143.75 |
| 0049729 | صحن ذهبي مجدول 30 سم 10 كجم | أواني ومستلزمات منزلية | كيلو 14 143.75 |
| 0041983 | صحن كنافة 430 بدون غطاء 1000 حبة جودي | ورقيات وبلاستيك | كيلو 14 120.17 |
| 8030042 | صحون المنيوم برست التوفير رقم 1635+ الغطاء 800 حب | أواني ومستلزمات منزلية | الحمدانية 294.4، الحرازات 350 |
| 0049889 | صوص لوتس 5 كجم F.M | معلبات وصلصات | كيلو 14 276 |
| 1081277 | طحينة سائلة الجميل تنك 14 كيلو | معلبات وصلصات | الحرازات 195 |
| 0561307 | طقم تباسي تقديم | أواني ومستلزمات منزلية | الحرازات 130 |
| 0041109 | طقم حافظات باصرة استيل 3 حبة 40 / 30 / 20 مل | أواني ومستلزمات منزلية | الحمدانية 182.85 |
| 0045909 | طقم قدور باصرة المنيوم مصري هرمي لماع | أواني ومستلزمات منزلية | الحمدانية 140 |
| 0027612 | عدس ابو جبة 15 كجم | عطارة: بهارات ومكسرات وأعشاب | الحمدانية 119.02، الحرازات 119.02 |
| 0028167 | عصارة برتقال ريبون 2- 109 | أواني ومستلزمات منزلية | الحرازات 155 |
| 0052654 | علب 7012 شفاف الراشد 200 حبة | أواني ومستلزمات منزلية | كيلو 14 158.7 |
| 0044248 | علب بلاستيك الراشد - TH - 5017 | ورقيات وبلاستيك | كيلو 14 135.24 |
| 0043882 | علب عصير فريش جاسكو 24 اونص شد 200 | ورقيات وبلاستيك | كيلو 14 132.82 |
| 0051120 | علب كب كيك 6 عين 7017 \*200 حبة الشخص | أواني ومستلزمات منزلية | كيلو 14 201.25 |
| 0049829 | علب كيك 15\*15\* 8 سم 400 قطعة | أواني ومستلزمات منزلية | كيلو 14 217.06 |
| 0044251 | علبة ايس كريم مربعة مع غطاء الراشد 450 حبة IC - 1 | ورقيات وبلاستيك | كيلو 14 258.06 |
| 0047521 | علبة بلاستيك مستطيل /غطاء شفاف و قاعدة بني غامق 48 | ورقيات وبلاستيك | الحرازات 180.78 |
| 0051119 | علبة رقم 645 شد 48 قطعة الشخص | ورقيات وبلاستيك | كيلو 14 134.55 |
| 0018911 | فرامة خضار متعددة الوظائف ريبون 500 واط 2 لتر | أواني ومستلزمات منزلية | المحاميد 133 |
| 0042856 | فلفل اسود حب فيتنامي 10 كجم | عطارة: بهارات ومكسرات وأعشاب | كيلو 14 455.4، الحرازات 455.4 |
| 0044148 | فلفل هالبينو حار شرائح الوادي لاند 10 كجم | عطارة: بهارات ومكسرات وأعشاب | كيلو 14 165.6 |
| 9952763 | فول سوداني ابيض محمص 20كجم | عطارة: بهارات ومكسرات وأعشاب | كيلو 14 196.07، الحرازات 196.07 |
| 0051419 | قشطة المائدة الريان سطل - 10 كيلو | ألبان وأجبان | الحرازات 125 |
| 0040855 | قشطة الملكة 10 كجم | معلبات وصلصات | كيلو 14 124.2 |
| 1031057 | قشطة عمارة 10 كجم | ألبان وأجبان | كيلو 14 177.1 |
| 0042788 | قصدير رول بخاري مدفون 24 \* ( 45 \* 14 \* 19 ) | ورقيات وبلاستيك | الحمدانية 207، الحرازات 198 |
| 9952762 | كاجو فيتنامي محمص w240 | عطارة: بهارات ومكسرات وأعشاب | كيلو 14 892.69 |
| 0047264 | كريمة البسكويت THE CHEF تعبئة 8 كجم | ألبان وأجبان | كيلو 14 213.9 |
| 0047268 | كريمة بودرة للخفق THE CHEF تعبئة 20 كجم 10 كجم | ألبان وأجبان | كيلو 14 172.5 |
| 0040184 | كيس بالة الغامدي تسويق 20 كجم رقم 18/15/22 | ورقيات وبلاستيك | كيلو 14 161.46 |
| 0040183 | كيس بالة الغامدي مخبز 20 كجم -رقم 15 | ورقيات وبلاستيك | كيلو 14 162.15، الحرازات 162.15 |
| 0040185 | كيس بالة الغامدي مخبز 20 كجم -رقم 22 | ورقيات وبلاستيك | كيلو 14 161.46، الحرازات 162.15 |
| 0032175 | لوز امريكي ني 30 / 27 رقم 1 | عطارة: بهارات ومكسرات وأعشاب | كيلو 14 811.84، الحرازات 670 |
| 0038382 | مخلل بوليفيا عمارة 15 كجم | معلبات وصلصات | كيلو 14 138 |
| 0043504 | مخلل ليمون شرائح الوادي لاند 15 كجم | معلبات وصلصات | كيلو 14 105.8 |
| 0039128 | مخلل مشكل بوليف عمارة 15 كجم | معلبات وصلصات | كيلو 14 110.4 |
| 0044172 | مربى مشكل | معلبات وصلصات | كيلو 14 213.9 |
| 0030861 | مكنسة 18 لتر 2000 واط -5750 -كروس | أواني ومستلزمات منزلية | كيلو 14 225 |
| 0028164 | مكنسة برميل كهربائي رصاصي - بني- 21 لتر 1800 واط | أواني ومستلزمات منزلية | كيلو 14 189، الحمدانية 189 |
| 0046084 | مكنسة كهربائية - 9043 | أواني ومستلزمات منزلية | المحاميد 169 |
| 0047270 | ورق زبدة 40 \* 60 سم 1000 ورق | ورقيات وبلاستيك | كيلو 14 179.4 |
