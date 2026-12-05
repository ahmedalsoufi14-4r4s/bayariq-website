import { CheckIcon } from '../components/Icons.jsx'
import ProductImage from '../components/ProductImage.jsx'
import { BUTTON_OUTLINE } from '../components/styles.js'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { fillIn } from '../lib/text.js'

// What the staff hid, one row for each product and branch, each with a button to show it again.
// A product that is no longer in the store's data is listed with its number only, so a decision
// about it can still be taken back.
//   entries: [{ code, branchId }]  (hiddenEntries in src/lib/productReview.js)
function HiddenList({ entries, byCode, busyKey, onShow }) {
  const { t, localize } = useLanguage()
  const texts = t.admin.products.hiddenList

  if (entries.length === 0) {
    return (
      <div className="space-y-3 rounded-2xl border border-dashed border-line p-6 text-center">
        <CheckIcon className="mx-auto size-10 text-main-ink" />
        <p className="text-lg font-bold">{texts.emptyTitle}</p>
        <p className="text-muted">{texts.empty}</p>
      </div>
    )
  }

  return (
    <ul aria-label={texts.title} className="space-y-3">
      {entries.map(({ code, branchId }) => {
        const product = byCode.get(code)
        const branch = store.branches.find((item) => item.id === branchId)
        const branchName = branch ? localize(branch, 'district') : branchId
        const name = product?.name ?? fillIn(texts.gone, { code })
        return (
          <li
            key={`${branchId}:${code}`}
            className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 shadow-sm"
          >
            {product && (
              <ProductImage
                product={product}
                small
                className="size-14 shrink-0 rounded-lg"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-bold">
                <bdi>{name}</bdi>
              </p>
              <p className="text-sm text-muted">
                {fillIn(texts.branchLine, { branch: branchName })}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onShow(code, branchId, name)}
              disabled={busyKey === `${code}:${branchId}`}
              aria-label={fillIn(texts.showLabel, {
                name,
                branch: branchName,
              })}
              className={`${BUTTON_OUTLINE} min-h-11 px-5`}
            >
              {texts.show}
            </button>
          </li>
        )
      })}
    </ul>
  )
}

export default HiddenList
