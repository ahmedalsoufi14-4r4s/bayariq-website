import EmptyState from '../components/EmptyState.jsx'
import { SearchIcon } from '../components/Icons.jsx'
import PageTitle from '../components/PageTitle.jsx'
import { BUTTON_MAIN } from '../components/styles.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import Link from '../router/Link.jsx'
import { usePageTitle } from '../router/usePageTitle.js'

// For an address that leads nowhere, like an old link to a product that is gone.
function NotFoundPage() {
  const { t } = useLanguage()
  usePageTitle(t.notFound.title)

  return (
    <div className="mx-auto max-w-2xl px-4 py-12">
      <PageTitle className="text-center">{t.notFound.title}</PageTitle>
      <div className="mt-6">
        <EmptyState Icon={SearchIcon} text={t.notFound.text}>
          <Link to="#/" className={`${BUTTON_MAIN} px-5 py-2`}>
            {t.notFound.home}
          </Link>
        </EmptyState>
      </div>
    </div>
  )
}

export default NotFoundPage
