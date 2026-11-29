import { useLanguage } from '../i18n/LanguageContext.js'
import Link from '../router/Link.jsx'
import { ChevronIcon } from './Icons.jsx'

// A link in the trail: grey, darker and underlined under the pointer, 44px tall for fingers.
const CRUMB_LINK =
  'inline-flex min-h-11 min-w-11 items-center underline-offset-4 transition duration-150 ease-out hover:text-ink hover:underline motion-safe:active:scale-95'

// "Home › Dairy & Cheese › Almarai milk": where the page sits in the store, each step a link
// back. items are { label, to } after Home; the last one is the page itself, without a link.
// <bdi> keeps each label in its own direction, so an Arabic product name stays in order inside
// the English trail.
function Breadcrumbs({ items }) {
  const { t } = useLanguage()

  return (
    <nav aria-label={t.breadcrumbs.label} className="text-sm">
      <ol className="flex flex-wrap items-center gap-x-1 text-muted">
        <li>
          <Link to="#/" className={CRUMB_LINK}>
            {t.breadcrumbs.home}
          </Link>
        </li>
        {items.map((item) => (
          <li key={item.label} className="flex min-w-0 items-center gap-1">
            <ChevronIcon className="size-4 shrink-0" />
            {item.to ? (
              <Link to={item.to} className={CRUMB_LINK}>
                <bdi>{item.label}</bdi>
              </Link>
            ) : (
              <span aria-current="page" className="line-clamp-1 text-ink">
                <bdi>{item.label}</bdi>
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  )
}

export default Breadcrumbs
