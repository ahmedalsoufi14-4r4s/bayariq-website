import { useLanguage } from '../i18n/LanguageContext.js'
import EmptyState from './EmptyState.jsx'
import { AlertIcon } from './Icons.jsx'
import { BUTTON_OUTLINE } from './styles.js'

// When a product file does not load (for example offline): a message with a button that tries
// again. role="alert" makes screen readers read it at once.
function LoadError({ onRetry }) {
  const { t } = useLanguage()

  return (
    <div role="alert">
      <EmptyState Icon={AlertIcon} text={t.products.loadFailed}>
        <button
          type="button"
          onClick={onRetry}
          className={`${BUTTON_OUTLINE} px-5 py-2`}
        >
          {t.products.tryAgain}
        </button>
      </EmptyState>
    </div>
  )
}

export default LoadError
