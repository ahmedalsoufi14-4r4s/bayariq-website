// THE ONLY FILE TO EDIT once we see the DataSpace API's real answer (docs/dataspace-api.md).
// Everything else in this folder reads the API through what is written here. The values below
// are guesses that fit the made-up sample in fixtures/sample-items.json; replace them with the
// real names.
//
// How to name a field: a dot path into one record ('item_code', 'price.amount',
// 'names.ar'), or a small function that gets the record and gives the value
// ((record) => record.names?.find((n) => n.lang === 'ar')?.text). null means "the API does not
// have it": the report then does not count it as missing.
//
// The URL and the key are NOT here: they are secrets, read from .env.secret
// (DATASPACE_API_BASE_URL, DATASPACE_API_KEY).

export const MAPPING = {
  // ── How to ask the API ──────────────────────────────────────────────────────────────────────
  api: {
    // How the key is sent:
    //   'header': in a header of its own (headerName below), like "X-API-Key: <key>"
    //   'bearer': "Authorization: Bearer <key>"
    //   'basic':  "Authorization: Basic …", with DATASPACE_API_KEY written as "user:password"
    auth: 'header',
    headerName: 'X-API-Key',
    // Give up on one request after this many milliseconds, and try again this many times
    // (after 1 s, 2 s, 4 s…, or what the API's Retry-After says).
    timeoutMs: 15000,
    retries: 3,
    // At most this many requests per second (ask the supervisor for the API's limit).
    requestsPerSecond: 2,
    // The items with their branch prices and quantities.
    items: {
      path: '/items',
      // Fixed query parameters sent with every request, like { active: 'true' }.
      query: {},
      // Where the list is in the answer: a dot path ('data', 'result.items'), or '' when the
      // answer itself is the list.
      itemsAt: 'data',
      // How the pages work:
      //   { style: 'page', pageParam: 'page', sizeParam: 'page_size', size: 200, firstPage: 1 }
      //   { style: 'offset', offsetParam: 'offset', limitParam: 'limit', size: 200 }
      //   { style: 'cursor', cursorParam: 'cursor', nextAt: 'next_cursor' }
      //   { style: 'none' } (everything in one answer)
      paging: {
        style: 'page',
        pageParam: 'page',
        sizeParam: 'page_size',
        size: 200,
        firstPage: 1,
      },
      // "Only what changed since …", once the API offers it: { param: 'updated_since' } (the
      // time is sent as an ISO date like 2027-01-15T08:00:00.000Z). null: always everything.
      changedSince: null,
    },
  },

  // ── What one record of the answer looks like ────────────────────────────────────────────────
  //   'nested':       one record per item, with its branches in a list inside it (fields.branches)
  //   'rowPerBranch': one record per item AND branch (the item's fields repeat on each row)
  layout: 'nested',

  fields: {
    code: 'item_code', // the POS code: the key of everything the staff decided (posCode)
    barcode: 'barcode',
    nameAr: 'name_ar',
    nameEn: 'name_en',
    unit: 'unit',
    category: 'category',
    // Only for 'nested': the list of the item's branches. The fields below are then read from
    // each entry of that list; for 'rowPerBranch' they are read from the record itself.
    branches: 'branches',
    branch: 'branch_code',
    price: 'price',
    quantity: 'quantity',
    // The till's own offer, when there is one (shown in the report only: version 1 of the site
    // has no special prices).
    offerPrice: 'offer_price',
    offerFrom: 'offer_from',
    offerTo: 'offer_to',
  },

  // Do the API's prices already include the 15% VAT? The report compares both ways with today's
  // prices and says which one fits: set this to match before switching.
  pricesIncludeVat: true,
  vatRate: 0.15,

  // Their branch code → our branch id (src/data/store.json). A code that is not here is left out
  // and listed in the report.
  branchIds: {
    '01': 'al-mahamid',
    '02': 'kilo-14',
    '03': 'al-hamdaniyah',
    '04': 'al-harazat',
  },

  // Their unit → our unit key (products.units in src/i18n/ar.json). An unknown unit counts as a
  // piece and is listed in the report.
  units: {
    حبة: 'piece',
    كيلو: 'kg',
    كيس: 'bag',
    ربطة: 'bundle',
    علبة: 'box',
    جالون: 'gallon',
    رول: 'roll',
    كرت: 'card',
    شدة: 'pack',
    كرتون: 'carton',
    بكت: 'packet',
    درزن: 'dozen',
    طقم: 'set',
    بالة: 'bale',
    تنك: 'tin',
    سطل: 'bucket',
    طبق: 'tray',
    شريط: 'strip',
    قطمة: 'sack',
    ضرف: 'sachet',
  },

  // Their category → our category id (src/data/categories.json). A category that is not here:
  // the product keeps the category it has on the site today, else "other".
  categories: {},

  // Fields that are never read, kept or written anywhere, whatever the API sends: cost prices
  // and anything like them (the repository is public). Matched against every field name, also
  // inside the branch list. The report lists their names only, never their values.
  dropFields: [
    /cost/i,
    /purchase/i,
    /buying/i,
    /margin/i,
    /profit/i,
    /supplier/i,
  ],
}
