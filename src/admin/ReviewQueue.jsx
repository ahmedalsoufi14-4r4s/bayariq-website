import { useState } from 'react'
import { CheckIcon } from '../components/Icons.jsx'
import ProductImage from '../components/ProductImage.jsx'
import { BUTTON_MAIN, BUTTON_OUTLINE } from '../components/styles.js'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { formatPrice } from '../lib/price.js'
import { ANSWERS, REVIEW_NAME_MAX } from '../lib/productReview.js'
import { fillIn } from '../lib/text.js'
import { INPUT } from './fields.js'

// How many questions show at first; "show more" adds as many again. The list gets shorter by
// itself as questions are answered.
const PAGE = 20

// The answers that approve the product, which are the main button; hiding is the quiet one.
const MAIN_ANSWERS = ['correct', 'onePiece', 'wholePack']

// The price review: the questions the product data could not answer by itself, as a list of cards
// like a quiz. Each shows the product (photo, name, the branch prices), the question in plain words
// and big answer buttons. An answer is saved at once, applies to the shop, and the card leaves the
// list (the screen offers Undo).
//   queue:    [{ product, group, question }] from reviewQueue (src/lib/productReview.js)
//   onAnswer: (product, choice, newName) => Promise, saves the answer
function ReviewQueue({ queue, busyCode, onAnswer }) {
  const { t, localize } = useLanguage()
  const texts = t.admin.products.review
  const [limit, setLimit] = useState(PAGE)
  // The card whose "fix the name" field is open, and what was typed.
  const [renaming, setRenaming] = useState(null)
  const [newName, setNewName] = useState('')

  if (queue.length === 0) {
    return (
      <div className="space-y-3 rounded-2xl border border-dashed border-line p-6 text-center">
        <CheckIcon className="mx-auto size-10 text-main-ink" />
        <p className="text-lg font-bold">{texts.emptyTitle}</p>
        <p className="text-muted">{texts.empty}</p>
      </div>
    )
  }

  const shown = queue.slice(0, limit)
  const count = (group) => queue.filter((entry) => entry.group === group).length
  const pricesText = (product) =>
    Object.entries(product.prices)
      .map(([branchId, price]) => {
        const branch = store.branches.find((item) => item.id === branchId)
        return `${branch ? localize(branch, 'district') : branchId} ${formatPrice(price, t.currency)}`
      })
      .join('، ')

  function startRename(product) {
    setRenaming(product.id)
    setNewName(product.name)
  }

  async function answer(product, choice, name) {
    const isSaved = await onAnswer(product, choice, name)
    // A saved answer takes the card away; a refused one keeps it (the screen says why).
    if (isSaved) setRenaming(null)
  }

  return (
    <div className="space-y-5">
      <ol aria-label={texts.listLabel} className="space-y-4">
        {shown.map(({ product, group, question }, index) => {
          const isFirstOfGroup = index === 0 || shown[index - 1].group !== group
          const isRenaming = renaming === product.id
          const isBusy = busyCode === product.id
          return (
            <li key={product.id} className="space-y-3">
              {isFirstOfGroup && (
                <h3 className="pt-2 text-lg font-bold">
                  {fillIn(texts[group], { count: count(group) })}
                </h3>
              )}
              <div className="space-y-4 rounded-2xl border border-line bg-surface p-4 shadow-sm">
                <div className="flex items-center gap-3">
                  <ProductImage
                    product={product}
                    small
                    className="size-16 shrink-0 rounded-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">
                      <bdi>{product.name}</bdi>
                    </p>
                    <p className="text-sm text-muted">
                      {fillIn(texts.prices, { prices: pricesText(product) })}
                    </p>
                  </div>
                </div>
                <div className="space-y-1 rounded-xl bg-main-soft p-3">
                  <p className="text-lg font-bold text-main-ink">
                    {texts.question[question]}
                  </p>
                  <p className="text-sm">
                    {question === 'price'
                      ? `${texts.reason[product.review.reason]} ${texts.priceHint}`
                      : product.review.shownAs === 'onePiece'
                        ? fillIn(texts.cartonHintShownAsOne, {
                            name: product.review.wholePackName,
                          })
                        : fillIn(texts.cartonHint, {
                            name: product.review.onePieceName,
                          })}
                  </p>
                </div>
                {isRenaming ? (
                  <form
                    onSubmit={(event) => {
                      event.preventDefault()
                      answer(product, 'rename', newName)
                    }}
                    className="space-y-3"
                  >
                    <div>
                      <label
                        htmlFor={`rename-${product.id}`}
                        className="font-bold"
                      >
                        {texts.nameLabel}
                      </label>
                      <input
                        id={`rename-${product.id}`}
                        lang="ar"
                        dir="rtl"
                        autoFocus
                        maxLength={REVIEW_NAME_MAX}
                        value={newName}
                        onChange={(event) => setNewName(event.target.value)}
                        aria-describedby={`rename-${product.id}-hint`}
                        className={INPUT}
                      />
                      <p
                        id={`rename-${product.id}-hint`}
                        className="mt-1 text-sm text-muted"
                      >
                        {texts.nameHint}
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="submit"
                        disabled={isBusy}
                        className={`${BUTTON_MAIN} min-h-12 px-4 font-bold`}
                      >
                        {texts.nameSave}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenaming(null)}
                        className={`${BUTTON_OUTLINE} min-h-12 px-4`}
                      >
                        {texts.nameCancel}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="grid grid-cols-2 gap-2">
                    {ANSWERS[question].map((choice, position, choices) => (
                      <button
                        key={choice}
                        type="button"
                        disabled={isBusy}
                        onClick={() =>
                          choice === 'rename'
                            ? startRename(product)
                            : answer(product, choice, '')
                        }
                        aria-label={fillIn(texts.answerLabel, {
                          answer: texts.answers[choice],
                          name: product.name,
                        })}
                        className={`${
                          MAIN_ANSWERS.includes(choice)
                            ? BUTTON_MAIN
                            : BUTTON_OUTLINE
                        } min-h-12 px-4 font-bold ${
                          // An odd last button takes the whole row.
                          position === choices.length - 1 &&
                          choices.length % 2 === 1
                            ? 'col-span-2'
                            : ''
                        }`}
                      >
                        {texts.answers[choice]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </li>
          )
        })}
      </ol>
      {queue.length > limit && (
        <button
          type="button"
          onClick={() => setLimit(limit + PAGE)}
          className={`${BUTTON_OUTLINE} min-h-12 w-full px-6`}
        >
          {fillIn(texts.showMore, { count: queue.length - limit })}
        </button>
      )}
    </div>
  )
}

export default ReviewQueue
