import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { formatPaymentMethods } from '../lib/payment.js'
import { isPlaceholder } from '../lib/placeholder.js'
import { fillIn } from '../lib/text.js'
import { CashIcon, DocumentIcon, StoreIcon } from './Icons.jsx'

// One detail with its icon.
function Detail({ Icon, children }) {
  return (
    <li className="flex items-start gap-1.5">
      <Icon className="mt-0.5 size-5 shrink-0" />
      <span>{children}</span>
    </li>
  )
}

// The company behind the store, as a list: its name, its commercial registration (the unified
// national number) and its VAT number, from store.json. withPayment adds how to pay at the door
// (the footer has it). A detail that is still NEEDS-AHMED says "coming soon". The footer and
// every info page show it.
function LegalDetails({ withPayment = false, className = '' }) {
  const { t, language, localize } = useLanguage()
  const value = (detail) => (isPlaceholder(detail) ? t.comingSoon : detail)

  return (
    <ul className={className}>
      <Detail Icon={StoreIcon}>{localize(store, 'company')}</Detail>
      <Detail Icon={DocumentIcon}>
        {t.footer.registration}: {value(store.commercialRegistration)}
      </Detail>
      <Detail Icon={DocumentIcon}>
        {t.footer.vat}: {value(store.vatNumber)}
      </Detail>
      {withPayment && (
        <Detail Icon={CashIcon}>
          {fillIn(t.footer.payment, {
            value: formatPaymentMethods(
              store.payment.methods,
              t.payment,
              language,
            ),
          })}
        </Detail>
      )}
    </ul>
  )
}

export default LegalDetails
