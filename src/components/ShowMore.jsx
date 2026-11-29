import { useLanguage } from '../i18n/LanguageContext.js'
import { fillIn } from '../lib/text.js'
import { BUTTON_OUTLINE } from './styles.js'

// Under a long list: how many products show out of how many, and a button for the next ones.
// Drawing thousands of cards at once would make the page slow.
function ShowMore({ shown, total, onShowMore }) {
  const { t } = useLanguage()
  if (shown >= total) return null

  return (
    <div className="mt-8 flex flex-col items-center gap-3">
      <p className="text-sm text-muted">
        {fillIn(t.listing.shown, { shown, total })}
      </p>
      <button
        type="button"
        onClick={onShowMore}
        className={`${BUTTON_OUTLINE} px-8 py-3`}
      >
        {t.listing.showMore}
      </button>
    </div>
  )
}

export default ShowMore
