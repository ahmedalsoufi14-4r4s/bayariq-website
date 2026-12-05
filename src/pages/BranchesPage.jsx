import BranchCard from '../components/BranchCard.jsx'
import Breadcrumbs from '../components/Breadcrumbs.jsx'
import PageTitle from '../components/PageTitle.jsx'
import { reveal } from '../components/reveal.js'
import { useLanguage } from '../i18n/LanguageContext.js'
import { useStore } from '../settings/SettingsContext.js'
import { usePageTitle } from '../router/usePageTitle.js'

// "Our branches" (#/branches): one card for each active branch in store.json, with its hours,
// address, phone, WhatsApp and map.
function BranchesPage() {
  const { t } = useLanguage()
  const store = useStore()
  usePageTitle(t.contact.title)

  return (
    <div className="mx-auto max-w-6xl px-4 pt-2 pb-16">
      <Breadcrumbs items={[{ label: t.contact.title }]} />
      <PageTitle>{t.contact.title}</PageTitle>
      <ul className="mt-6 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {store.branches.map((branch) => (
          <li key={branch.id} ref={reveal} className="reveal">
            <BranchCard branch={branch} />
          </li>
        ))}
      </ul>
    </div>
  )
}

export default BranchesPage
