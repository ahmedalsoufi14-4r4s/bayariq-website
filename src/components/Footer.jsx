import categories from '../data/categories.json'
import store from '../data/store.json'
import { useLanguage } from '../i18n/LanguageContext.js'
import { isPlaceholder } from '../lib/placeholder.js'
import { categoryHash, INFO_PAGES } from '../lib/routes.js'
import { fillIn } from '../lib/text.js'
import Link from '../router/Link.jsx'
import { useTour } from '../tour/TourContext.js'
import { CashIcon, DocumentIcon, ShareIcon } from './Icons.jsx'
import WaveDivider from './WaveDivider.jsx'

// How many departments the footer lists; the rest are behind "All departments".
const DEPARTMENT_COUNT = 9

// A footer link: full white text (white on the green is only just above AA, so never
// see-through), underlined under the pointer, 44px tall for fingers, a little smaller while
// pressed. Keyboard focus is white here (surface-main in index.css).
const FOOTER_LINK =
  'inline-flex min-h-11 items-center underline-offset-4 transition duration-150 ease-out hover:underline motion-safe:active:scale-95'

// A column of links with its title.
function FooterColumn({ title, children }) {
  return (
    <nav aria-label={title}>
      <h2 className="font-bold">{title}</h2>
      <ul className="mt-2">{children}</ul>
    </nav>
  )
}

// A store detail, or "coming soon" while it is still NEEDS-AHMED.
function detail(value, t) {
  return isPlaceholder(value) ? t.comingSoon : value
}

// The store's footer on a green band: the logo and the social accounts, the departments, the
// branches, customer service (the policies, contact and Help), and the legal details: payment on
// delivery, the commercial registration and the VAT number (NEEDS-AHMED until the family sends
// them, so "coming soon" for now).
function Footer({ onOpenCategories }) {
  const { t, localize } = useLanguage()
  const { startTour } = useTour()
  const year = new Date().getFullYear()

  return (
    <>
      <WaveDivider />
      {/* pb-24 keeps the last line clear of the round chat button in the corner (ChatBot.jsx). */}
      <footer className="surface-main text-sm">
        <div className="mx-auto grid max-w-6xl gap-x-8 gap-y-8 px-4 pt-6 sm:grid-cols-2 lg:grid-cols-[22rem_1fr_1fr_1fr]">
          <div className="flex flex-col items-start gap-4 sm:col-span-2 lg:col-span-1">
            {/* The full logo (mark and both names) on a white plate, so it looks the same in
                light and dark mode. It is a card, so it lifts, tilts and glows under the pointer
                or a tap. public/logo.webp is made from photos/logo.png by `npm run images`, at
                twice this size for sharp phone screens. width and height keep its room while it
                loads. */}
            <div className="card rounded-2xl bg-logo-paper px-4 py-3 shadow-md shadow-black/20">
              <img
                src={`${import.meta.env.BASE_URL}logo.webp`}
                alt={t.footer.logoAlt}
                width={640}
                height={160}
                loading="lazy"
                decoding="async"
                className="h-auto w-72 sm:w-80"
              />
            </div>
            <p>{t.footer.about}</p>
            {/* NEEDS-AHMED: the social accounts ("social" in store.json). A small card in a
                darker green, so it reacts like every box; its icon wiggles. */}
            {isPlaceholder(store.social) && (
              <p className="card flex items-center gap-2 rounded-2xl bg-main-hover px-4 py-3">
                <ShareIcon className="size-5 shrink-0 motion-safe:card-active:animate-wiggle" />
                {t.footer.social}
              </p>
            )}
          </div>

          <FooterColumn title={t.footer.departments}>
            {categories.slice(0, DEPARTMENT_COUNT).map((category) => (
              <li key={category.id}>
                <Link to={categoryHash(category.id)} className={FOOTER_LINK}>
                  {localize(category, 'name')}
                </Link>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={onOpenCategories}
                className={`${FOOTER_LINK} font-bold underline`}
              >
                {t.footer.allDepartments}
              </button>
            </li>
          </FooterColumn>

          <FooterColumn title={t.footer.branches}>
            {store.branches.map((branch) => (
              <li key={branch.id}>
                <Link to="#/branches" className={FOOTER_LINK}>
                  {fillIn(t.contact.branch, {
                    district: localize(branch, 'district'),
                  })}
                </Link>
                {!isPlaceholder(branch.phone) && (
                  <p className="-mt-2 mb-1">
                    {/* dir="ltr" keeps the groups of digits in order inside Arabic text. */}
                    <span dir="ltr">{branch.phone}</span>
                  </p>
                )}
              </li>
            ))}
          </FooterColumn>

          <FooterColumn title={t.footer.service}>
            {INFO_PAGES.map((page) => (
              <li key={page}>
                <Link to={`#/${page}`} className={FOOTER_LINK}>
                  {t.info[page].title}
                </Link>
              </li>
            ))}
            <li>
              {/* Help starts the tour of the site. Focus comes back to this button afterwards. */}
              <button
                type="button"
                onClick={(event) => startTour(event.currentTarget)}
                className={`${FOOTER_LINK} underline hover:decoration-2`}
              >
                {t.branchBar.help}
              </button>
            </li>
            <li>
              {/* The sources and licenses of the product photos, on their own page. */}
              <a
                href={`${import.meta.env.BASE_URL}photo-credits.html`}
                className={`${FOOTER_LINK} underline hover:decoration-2`}
              >
                {t.footer.photoCredits}
              </a>
            </li>
          </FooterColumn>
        </div>

        <div className="mx-auto mt-8 max-w-6xl px-4">
          <div className="border-t border-on-main/30 pt-4 pb-24">
            <ul className="flex flex-wrap gap-x-6 gap-y-2">
              <li className="flex items-center gap-1.5">
                <CashIcon className="size-5 shrink-0" />
                {fillIn(t.footer.payment, {
                  value: detail(localize(store, 'paymentOnDelivery'), t),
                })}
              </li>
              <li className="flex items-center gap-1.5">
                <DocumentIcon className="size-5 shrink-0" />
                {fillIn(t.footer.registration, {
                  value: detail(store.commercialRegistration, t),
                })}
              </li>
              <li className="flex items-center gap-1.5">
                <DocumentIcon className="size-5 shrink-0" />
                {fillIn(t.footer.vat, { value: detail(store.vatNumber, t) })}
              </li>
            </ul>
            <p className="mt-4">
              © {year} {localize(store, 'name')}. {t.footer.rights}
            </p>
          </div>
        </div>
      </footer>
    </>
  )
}

export default Footer
